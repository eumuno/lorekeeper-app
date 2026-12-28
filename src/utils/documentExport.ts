// Author: EuMuno (@eumuno)

import { DOCUMENT_TITLE_MAX_LENGTH, shortenGeneratedLabel } from './textLimits';

export type MarkdownImportErrorCode =
  | 'invalidType'
  | 'emptyFile'
  | 'tooLarge'
  | 'binaryFile'
  | 'invalidEncoding'
  | 'readFailed';

export interface ParsedMarkdownFile {
  fileName: string;
  suggestedTitle: string;
  content: string;
  sizeBytes: number;
}

const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB
const MARKDOWN_EXT_PATTERN = /\.(?:md|markdown)$/i;
const WINDOWS_RESERVED_NAME_PATTERN =
  /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

function guardWindowsReservedName(name: string): string {
  const firstDot = name.indexOf('.');
  const stem = (firstDot === -1 ? name : name.slice(0, firstDot)).trim();
  const rest = firstDot === -1 ? '' : name.slice(firstDot);
  if (WINDOWS_RESERVED_NAME_PATTERN.test(stem)) {
    return `${stem}-file${rest}`.slice(0, 120);
  }
  return name;
}

/**
 * Sanitizes a document title into a safe cross-platform filename while
 * preserving accents and Unicode letters whenever possible and avoiding
 * Windows reserved device names (e.g. CON, PRN, AUX, NUL, COM1-9, LPT1-9).
 */
export function sanitizeFilename(rawTitle: string, fallback: string): string {
  const cleaned = rawTitle
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '')
    .trim()
    .slice(0, 120);

  return guardWindowsReservedName(cleaned || fallback);
}

/**
 * Exports raw Markdown content as a UTF-8 `.md` file without altering syntax
 * or inline HTML.
 */
export function exportDocumentAsMarkdown(
  title: string,
  rawContent: string,
  fallbackFilename: string
): void {
  const baseName = sanitizeFilename(title, fallbackFilename);
  const fileName = baseName.toLowerCase().endsWith('.md')
    ? baseName
    : `${baseName}.md`;

  const blob = new Blob([rawContent], {
    type: 'text/markdown;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);

  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function waitForFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    const step = (remaining: number) => {
      if (remaining <= 0) {
        resolve();
        return;
      }
      window.requestAnimationFrame(() => step(remaining - 1));
    };
    step(count);
  });
}

/**
 * Ensures every `<details>` inside the print sheet is expanded and waits for
 * all `<img>` elements (Markdown images and/or character avatar) to finish
 * loading, bounded by a short timeout so unreachable remote images never hang
 * the print dialog.
 */
export async function preparePrintSheetForPdf(options: {
  selector?: string;
  expectSelector?: string;
  timeoutMs?: number;
} = {}): Promise<void> {
  const {
    selector = '.lk-print-sheet',
    expectSelector,
    timeoutMs = 2800,
  } = options;

  const deadline = Date.now() + timeoutMs;
  await waitForFrames(2);

  if (expectSelector) {
    while (Date.now() < deadline && !document.querySelector(expectSelector)) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 60));
    }
  }

  const sheet = document.querySelector<HTMLElement>(selector);
  if (!sheet) return;

  // Guarantee collapsed <details> blocks are expanded in the print sheet
  for (const detailsEl of Array.from(sheet.querySelectorAll('details'))) {
    detailsEl.setAttribute('open', '');
  }

  const images = Array.from(sheet.querySelectorAll<HTMLImageElement>('img'));
  const pending = images.filter((img) => !img.complete);
  if (pending.length === 0) return;

  const remainingMs = Math.max(200, deadline - Date.now());
  await Promise.race([
    Promise.all(
      pending.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete) {
              resolve();
              return;
            }
            const done = () => resolve();
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          })
      )
    ),
    new Promise<void>((resolve) => window.setTimeout(resolve, remainingMs)),
  ]);
}

/**
 * Triggers the browser print / Save as PDF dialog while temporarily setting
 * `document.title` to the sanitized document title so the suggested PDF
 * filename matches the document.
 */
export function printDocumentAsPdf(
  title: string,
  fallbackFilename: string
): void {
  const previousTitle = document.title;
  const pdfTitle = sanitizeFilename(title, fallbackFilename);

  let restored = false;
  const restoreTitle = () => {
    if (restored) return;
    restored = true;
    document.title = previousTitle;
    window.removeEventListener('afterprint', restoreTitle);
  };

  document.title = pdfTitle;
  window.addEventListener('afterprint', restoreTitle);

  try {
    window.print();
  } finally {
    // Fallback for browsers where `afterprint` may not fire reliably
    window.setTimeout(restoreTitle, 1000);
  }
}

export class MarkdownImportError extends Error {
  public readonly code: MarkdownImportErrorCode;

  constructor(code: MarkdownImportErrorCode) {
    super(code);
    this.name = 'MarkdownImportError';
    this.code = code;
  }
}

/**
 * Validates and reads a `.md` or `.markdown` file as UTF-8 while preserving
 * raw Markdown and inline HTML intact.
 */
export async function readMarkdownFile(file: File): Promise<ParsedMarkdownFile> {
  if (!MARKDOWN_EXT_PATTERN.test(file.name)) {
    throw new MarkdownImportError('invalidType');
  }

  if (file.size === 0) {
    throw new MarkdownImportError('emptyFile');
  }

  if (file.size > MAX_IMPORT_BYTES) {
    throw new MarkdownImportError('tooLarge');
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    throw new MarkdownImportError('readFailed');
  }

  const bytes = new Uint8Array(buffer);
  const sampleLength = Math.min(bytes.length, 4096);
  for (let i = 0; i < sampleLength; i += 1) {
    if (bytes[i] === 0) {
      throw new MarkdownImportError('binaryFile');
    }
  }

  let decoded: string;
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    decoded = decoder.decode(bytes);
  } catch {
    throw new MarkdownImportError('invalidEncoding');
  }

  // Strip optional UTF-8 BOM only; preserve all Markdown and inline HTML verbatim
  const content = decoded.replace(/^\uFEFF/, '');
  if (!content.trim()) {
    throw new MarkdownImportError('emptyFile');
  }

  const suggestedTitle = shortenGeneratedLabel(
    file.name.replace(MARKDOWN_EXT_PATTERN, '').trim(),
    DOCUMENT_TITLE_MAX_LENGTH
  );

  return {
    fileName: file.name,
    suggestedTitle,
    content,
    sizeBytes: file.size,
  };
}
