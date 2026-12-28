// Author: EuMuno (@eumuno)

import MarkdownIt from 'markdown-it';
import DOMPurify from 'dompurify';

type MarkdownItInstance = InstanceType<typeof MarkdownIt>;

export interface RenderSafeMarkdownOptions {
  /**
   * When true, task list checkboxes are rendered enabled so the caller can
   * handle click/change events and sync back to the raw Markdown source.
   * Defaults to false (read-only / print mode).
   */
  interactiveTasks?: boolean;
  /**
   * When true, attaches safe numeric `data-source-line` attributes to block
   * elements for accurate split-view scroll synchronization.
   */
  includeSourceLines?: boolean;
  /**
   * When true, forces every `<details>` element to include the `open`
   * attribute so collapsed sections are fully visible when printing to PDF.
   */
  expandDetails?: boolean;
}

const ALIGN_ALLOWED_TAGS = new Set([
  'DIV',
  'P',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'SPAN',
  'TH',
  'TD',
]);

const ALIGN_ALLOWED_VALUES = new Set(['left', 'center', 'right', 'justify']);

const TASK_LINE_REGEX = /^((?:\s*>\s*)*\s*(?:[-*+]|\d+[.)])\s+)\[([ xX])\]((?:\s+.*)?)$/;

/**
 * Ensures `<div align="...">` blocks that wrap Markdown syntax without an
 * internal blank line still have their inner Markdown parsed by markdown-it
 * (CommonMark HTML block type 6 otherwise treats everything until a blank line
 * as raw HTML). Fenced code blocks are left untouched.
 */
function alignedDivBlockPlugin(md: MarkdownItInstance): void {
  md.core.ruler.before('block', 'lorekeeper_aligned_div_blocks', (state) => {
    const lines = state.src.split('\n');
    const output: string[] = [];
    const lineMap: number[] = [];
    let inFence = false;
    let fenceMarker = '';
    let openAlignedDivDepth = 0;

    const pushLine = (text: string, originalLine: number) => {
      output.push(text);
      lineMap.push(originalLine);
    };

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const trimmed = line.trim();

      const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);
      if (fenceMatch) {
        if (!inFence) {
          inFence = true;
          fenceMarker = fenceMatch[1][0];
        } else if (trimmed.startsWith(fenceMarker.repeat(3))) {
          inFence = false;
          fenceMarker = '';
        }
        pushLine(line, i);
        continue;
      }

      if (inFence) {
        pushLine(line, i);
        continue;
      }

      if (/^<div\b[^>]*\balign\s*=\s*["']?(?:left|center|right|justify)["']?[^>]*>$/i.test(trimmed)) {
        openAlignedDivDepth += 1;
        pushLine(line, i);
        const nextLine = lines[i + 1];
        if (nextLine !== undefined && nextLine.trim() !== '') {
          pushLine('', i);
        }
        continue;
      }

      if (openAlignedDivDepth > 0 && /^<\/div>$/i.test(trimmed)) {
        openAlignedDivDepth -= 1;
        if (output.length > 0 && output[output.length - 1].trim() !== '') {
          pushLine('', i);
        }
        pushLine(line, i);
        const nextLine = lines[i + 1];
        if (nextLine !== undefined && nextLine.trim() !== '') {
          pushLine('', i);
        }
        continue;
      }

      pushLine(line, i);
    }

    state.src = output.join('\n');
    if (state.env && typeof state.env === 'object') {
      (state.env as Record<string, unknown>).__lkLineMap = lineMap;
    }
  });
}

/**
 * Lightweight markdown-it plugin that converts GitHub-style task lists
 * (`- [ ] item` and `- [x] item`) into accessible checkboxes tagged with
 * their 0-based source line index (`data-task-line`).
 */
function taskListPlugin(md: MarkdownItInstance): void {
  md.core.ruler.after('inline', 'lorekeeper_task_lists', (state) => {
    const tokens = state.tokens;
    const lineMap =
      state.env && typeof state.env === 'object'
        ? ((state.env as Record<string, unknown>).__lkLineMap as number[] | undefined)
        : undefined;

    for (let i = 2; i < tokens.length; i += 1) {
      const token = tokens[i];
      if (token.type !== 'inline' || !token.children || token.children.length === 0) {
        continue;
      }

      const prevToken = tokens[i - 1];
      const prevPrevToken = tokens[i - 2];
      if (prevToken.type !== 'paragraph_open' || prevPrevToken.type !== 'list_item_open') {
        continue;
      }

      const firstChild = token.children[0];
      if (firstChild.type !== 'text') {
        continue;
      }

      const match = firstChild.content.match(/^\[([ xX])\](?:\s+|$)/);
      if (!match) {
        continue;
      }

      const isChecked = match[1].toLowerCase() === 'x';
      firstChild.content = firstChild.content.slice(match[0].length);

      const mappedLine = prevPrevToken.map?.[0] ?? prevToken.map?.[0];
      const sourceLine =
        typeof mappedLine === 'number'
          ? (lineMap?.[mappedLine] ?? mappedLine)
          : undefined;
      const lineAttr =
        typeof sourceLine === 'number' ? ` data-task-line="${sourceLine}"` : '';

      const env =
        state.env && typeof state.env === 'object'
          ? (state.env as Record<string, unknown>)
          : undefined;
      const taskToken =
        typeof env?.__lkTaskToken === 'string' ? env.__lkTaskToken : '';
      const tokenAttr = taskToken ? ` data-lk-task-token="${taskToken}"` : '';

      const checkboxToken = new state.Token('html_inline', '', 0);
      checkboxToken.content = isChecked
        ? `<input type="checkbox" class="lk-task-checkbox"${lineAttr}${tokenAttr} checked disabled />`
        : `<input type="checkbox" class="lk-task-checkbox"${lineAttr}${tokenAttr} disabled />`;

      token.children.unshift(checkboxToken);
      prevPrevToken.attrJoin('class', 'lk-task-item');
    }
  });
}

/**
 * Attaches 0-based source line indices (`data-source-line`) to rendered block
 * elements when requested by split-view scroll synchronization.
 */
function sourceLinePlugin(md: MarkdownItInstance): void {
  md.core.ruler.after('block', 'lorekeeper_source_lines', (state) => {
    const env =
      state.env && typeof state.env === 'object'
        ? (state.env as Record<string, unknown>)
        : undefined;
    if (!env?.__lkIncludeSourceLines) return;

    const lineMap = env.__lkLineMap as number[] | undefined;
    const sourceLineToken =
      typeof env.__lkSourceLineToken === 'string'
        ? env.__lkSourceLineToken
        : '';
    if (!sourceLineToken) return;

    for (const token of state.tokens) {
      if (!token.map || token.nesting < 0) continue;
      if (
        token.type === 'paragraph_open' ||
        token.type === 'heading_open' ||
        token.type === 'blockquote_open' ||
        token.type === 'bullet_list_open' ||
        token.type === 'ordered_list_open' ||
        token.type === 'list_item_open' ||
        token.type === 'table_open' ||
        token.type === 'tr_open' ||
        token.type === 'hr' ||
        token.type === 'fence' ||
        token.type === 'code_block'
      ) {
        const mappedStart = token.map[0];
        const sourceLine = lineMap?.[mappedStart] ?? mappedStart;
        token.attrSet('data-source-line', String(sourceLine));
        token.attrSet('data-lk-sl-token', sourceLineToken);
      }
    }
  });
}

const md = new MarkdownIt({
  html: true,
  linkify: true,
  breaks: true,
  typographer: false,
});

md.use(alignedDivBlockPlugin);
md.use(sourceLinePlugin);
md.use(taskListPlugin);

const ALLOWED_TAGS = [
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'br',
  'hr',
  'strong',
  'b',
  'em',
  'i',
  'del',
  's',
  'strike',
  'u',
  'mark',
  'sup',
  'sub',
  'kbd',
  'small',
  'abbr',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'a',
  'img',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'details',
  'summary',
  'div',
  'span',
  'input',
];

const ALLOWED_ATTR = [
  'href',
  'title',
  'alt',
  'src',
  'width',
  'height',
  'class',
  'id',
  'open',
  'align',
  'colspan',
  'rowspan',
  'start',
  'type',
  'checked',
  'disabled',
  'data-task-line',
  'data-source-line',
  'target',
  'rel',
  'lang',
  'dir',
];

// Non-URI attributes that must not be tested against ALLOWED_URI_REGEXP
// (keeping `href` and `src` strictly validated against ALLOWED_URI_REGEXP).
const URI_SAFE_NON_LINK_ATTR = [
  'width',
  'height',
  'open',
  'align',
  'colspan',
  'rowspan',
  'start',
  'type',
  'checked',
  'disabled',
  'data-task-line',
  'data-source-line',
  'target',
  'rel',
  'lang',
  'dir',
];

const FORBID_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'button',
  'textarea',
  'select',
  'option',
  'meta',
  'link',
  'base',
  'svg',
  'math',
];

let hooksRegistered = false;
let currentInteractiveTasks = false;
let currentIncludeSourceLines = false;
let currentExpandDetails = false;
let currentRenderTaskToken: string | null = null;
let currentRenderSourceLineToken: string | null = null;
let renderTokenCounter = 0;
const verifiedTaskCheckboxes = new WeakSet<Element>();
const verifiedSourceLineElements = new WeakSet<Element>();

function generateRenderTaskToken(): string {
  renderTokenCounter += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${crypto.randomUUID()}-${renderTokenCounter}`;
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${renderTokenCounter}`;
}

function ensurePurifyHooks(): void {
  if (hooksRegistered || typeof window === 'undefined') return;
  hooksRegistered = true;

  // Allow <input> solely as task-list checkboxes generated by taskListPlugin in the current render,
  // and verify plugin-generated `data-source-line` attributes for split-view scroll sync.
  DOMPurify.addHook('uponSanitizeElement', (node) => {
    if (node instanceof Element && currentIncludeSourceLines) {
      const slToken = node.getAttribute('data-lk-sl-token');
      const slValue = node.getAttribute('data-source-line');
      if (
        slToken !== null &&
        currentRenderSourceLineToken !== null &&
        slToken === currentRenderSourceLineToken &&
        slValue !== null &&
        /^\d+$/.test(slValue)
      ) {
        verifiedSourceLineElements.add(node);
      }
      if (slToken !== null) {
        node.removeAttribute('data-lk-sl-token');
      }
    }

    if (node.nodeName.toUpperCase() === 'INPUT') {
      const el = node as Element;
      const type = el.getAttribute('type')?.toLowerCase();
      const hasTaskClass = el.classList?.contains('lk-task-checkbox') ?? false;
      const taskLine = el.getAttribute('data-task-line');
      const hasValidTaskLine = taskLine !== null && /^\d+$/.test(taskLine);
      const token = el.getAttribute('data-lk-task-token');
      const hasValidToken =
        currentRenderTaskToken !== null && token === currentRenderTaskToken;

      if (type !== 'checkbox' || !hasTaskClass || !hasValidTaskLine || !hasValidToken) {
        node.parentNode?.removeChild(node);
        return;
      }

      verifiedTaskCheckboxes.add(el);
      el.removeAttribute('data-lk-task-token');

      if (currentInteractiveTasks) {
        el.removeAttribute('disabled');
      } else {
        el.setAttribute('disabled', '');
      }
    }
  });

  // Preserve numeric `data-task-line` exclusively on verified plugin-generated task checkboxes
  // and numeric `data-source-line` on verified plugin-generated block elements,
  // while keeping `ALLOW_DATA_ATTR: false` for every other `data-*` attribute/element.
  DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
    const attrName = data.attrName.toLowerCase();
    if (attrName === 'data-source-line') {
      if (
        currentIncludeSourceLines &&
        node instanceof Element &&
        verifiedSourceLineElements.has(node) &&
        /^\d+$/.test(data.attrValue)
      ) {
        data.forceKeepAttr = true;
      } else {
        data.keepAttr = false;
      }
      return;
    }

    if (attrName !== 'data-task-line') return;

    const isTaskCheckbox =
      node.nodeName.toUpperCase() === 'INPUT' &&
      verifiedTaskCheckboxes.has(node as Element) &&
      node.getAttribute('type')?.toLowerCase() === 'checkbox' &&
      node.classList.contains('lk-task-checkbox') &&
      /^\d+$/.test(data.attrValue);

    if (isTaskCheckbox) {
      data.forceKeepAttr = true;
    } else {
      data.keepAttr = false;
    }
  });

  // Restrict `align` to allowed tags/values, restrict <input> attributes, and harden external links
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (!(node instanceof Element)) return;

    const tagName = node.tagName.toUpperCase();

    if (tagName === 'INPUT') {
      if (!verifiedTaskCheckboxes.has(node)) {
        node.parentNode?.removeChild(node);
        return;
      }
      const allowedInputAttrs = new Set([
        'type',
        'class',
        'checked',
        'disabled',
        'data-task-line',
      ]);
      for (const attr of Array.from(node.attributes)) {
        if (!allowedInputAttrs.has(attr.name.toLowerCase())) {
          node.removeAttribute(attr.name);
        }
      }
      node.setAttribute('type', 'checkbox');
      node.setAttribute('class', 'lk-task-checkbox');
      if (currentInteractiveTasks) {
        node.removeAttribute('disabled');
      } else {
        node.setAttribute('disabled', '');
      }
      return;
    }

    if (node.hasAttribute('align')) {
      const alignValue = node.getAttribute('align')?.trim().toLowerCase() ?? '';
      if (ALIGN_ALLOWED_TAGS.has(tagName) && ALIGN_ALLOWED_VALUES.has(alignValue)) {
        node.setAttribute('align', alignValue);
      } else {
        node.removeAttribute('align');
      }
    }

    if (tagName === 'DETAILS' && currentExpandDetails) {
      node.setAttribute('open', '');
    }

    if (tagName === 'A') {
      const href = node.getAttribute('href') ?? '';
      if (/^https?:\/\//i.test(href)) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      } else {
        node.removeAttribute('target');
        node.removeAttribute('rel');
      }
    }
  });
}

/**
 * Toggles the task checkbox at a 0-based line index in raw Markdown while
 * preserving indentation, blockquote prefixes, list marker (`-`, `*`, `+`, or `1.`),
 * line endings (`\r\n` vs `\n`), and the remaining text on the line.
 */
export function toggleMarkdownTaskAtLine(
  rawMarkdown: string,
  lineIndex: number,
  nextChecked?: boolean
): string {
  if (!rawMarkdown || lineIndex < 0) return rawMarkdown;

  const lineEnding = rawMarkdown.includes('\r\n') ? '\r\n' : '\n';
  const lines = rawMarkdown.split(/\r?\n/);

  if (lineIndex >= lines.length) return rawMarkdown;

  const targetLine = lines[lineIndex];
  const match = targetLine.match(TASK_LINE_REGEX);
  if (!match) return rawMarkdown;

  const [, prefix, currentState, suffix] = match;
  const isCurrentlyChecked = currentState.toLowerCase() === 'x';
  const shouldBeChecked =
    typeof nextChecked === 'boolean' ? nextChecked : !isCurrentlyChecked;

  if (shouldBeChecked === isCurrentlyChecked) {
    return rawMarkdown;
  }

  lines[lineIndex] = `${prefix}[${shouldBeChecked ? 'x' : ' '}]${suffix}`;
  return lines.join(lineEnding);
}

/**
 * Renders raw Markdown (with safe inline HTML such as <u>, <mark>, <sup>, <sub>,
 * <details>, <summary>, <kbd>, <br>) into sanitized HTML for preview/print only.
 * Never mutates or replaces the stored raw Markdown source.
 */
export function renderSafeMarkdown(
  rawMarkdown: string,
  options: RenderSafeMarkdownOptions = {}
): string {
  if (!rawMarkdown) return '';
  ensurePurifyHooks();

  const includeSourceLines = Boolean(options.includeSourceLines);
  const renderTaskToken = generateRenderTaskToken();
  const renderSourceLineToken = includeSourceLines
    ? generateRenderTaskToken()
    : null;
  const renderedHtml = md.render(rawMarkdown, {
    __lkTaskToken: renderTaskToken,
    __lkIncludeSourceLines: includeSourceLines,
    __lkSourceLineToken: renderSourceLineToken,
  });
  currentInteractiveTasks = Boolean(options.interactiveTasks);
  currentIncludeSourceLines = includeSourceLines;
  currentExpandDetails = Boolean(options.expandDetails);
  currentRenderTaskToken = renderTaskToken;
  currentRenderSourceLineToken = renderSourceLineToken;
  try {
    return DOMPurify.sanitize(renderedHtml, {
      ALLOWED_TAGS,
      ALLOWED_ATTR,
      ADD_URI_SAFE_ATTR: URI_SAFE_NON_LINK_ATTR,
      FORBID_TAGS,
      ALLOW_DATA_ATTR: false,
      // Allow http(s):, mailto:, hash fragments, and single-slash local paths (reject protocol-relative `//...`)
      ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):|\/(?!\/)|#)/i,
    });
  } finally {
    currentInteractiveTasks = false;
    currentIncludeSourceLines = false;
    currentExpandDetails = false;
    currentRenderTaskToken = null;
    currentRenderSourceLineToken = null;
  }
}
