// Author: EuMuno (@eumuno)

import {
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { Compartment, EditorSelection, EditorState } from '@codemirror/state';
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder as cmPlaceholder,
} from '@codemirror/view';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands';
import {
  HighlightStyle,
  bracketMatching,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { closeSearchPanel, search, searchKeymap } from '@codemirror/search';
import { tags as lezerTags } from '@lezer/highlight';
import { useTranslation } from 'react-i18next';
import { useTheme, type Theme } from '../../contexts/ThemeContext';

export type MarkdownFormatAction =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bold'
  | 'italic'
  | 'strikethrough'
  | 'underline'
  | 'bulletList'
  | 'orderedList'
  | 'taskList'
  | 'blockquote'
  | 'link'
  | 'image'
  | 'table'
  | 'inlineCode'
  | 'codeBlock'
  | 'horizontalRule';

export interface EditorScrollInfo {
  topLine: number;
  scrollTop: number;
  maxScroll: number;
  totalLines: number;
  activeLine: number;
}

export interface MarkdownCodeEditorHandle {
  applyFormat: (action: MarkdownFormatAction) => void;
  focus: () => void;
  requestMeasure: () => void;
  closeSearch: () => void;
  getValue: () => string;
  setValue: (nextValue: string) => void;
  replaceLine: (lineIndex: number, nextLineText: string) => void;
  getScrollInfo: () => EditorScrollInfo | null;
  scrollToLine: (lineIndex: number, ratioFallback?: number) => void;
  scrollToRatio: (ratio: number) => void;
}

interface MarkdownCodeEditorProps {
  value?: string;
  initialValue?: string;
  onChange?: (nextValue: string) => void;
  onDocChange?: (meta: { length: number; activeLine: number; totalLines: number }) => void;
  onScroll?: () => void;
  onManualSave?: () => void;
  readOnly?: boolean;
  className?: string;
}

function buildLorekeeperTheme(theme: Theme) {
  const isDark = theme === 'dark';

  const baseTheme = EditorView.theme(
    {
      '&': {
        backgroundColor: 'var(--lk-paper)',
        color: 'var(--lk-ink)',
        fontFamily: 'var(--font-mono)',
        fontSize: '0.9rem',
        lineHeight: '1.7',
        height: '100%',
        maxHeight: '100%',
        minHeight: '0',
        display: 'flex',
        flexDirection: 'column',
        flex: '1 1 0%',
      },
      '&.cm-focused': {
        outline: 'none',
      },
      '.cm-scroller': {
        fontFamily: 'var(--font-mono)',
        overflow: 'auto',
        flex: '1 1 0%',
        minHeight: '0',
        WebkitOverflowScrolling: 'touch',
      },
      '.cm-content': {
        padding: '1rem 1.15rem 2.5rem',
        caretColor: 'var(--lk-accent)',
        minHeight: '100%',
      },
      '.cm-line': {
        paddingLeft: '0.25rem',
      },
      '.cm-gutters': {
        backgroundColor: 'var(--lk-surface-muted)',
        color: 'var(--lk-ink-muted)',
        borderRight: '1px solid var(--lk-border)',
        userSelect: 'none',
      },
      '.cm-lineNumbers .cm-gutterElement': {
        padding: '0 0.7rem 0 0.6rem',
        fontSize: '0.78rem',
      },
      '.cm-activeLine': {
        backgroundColor: isDark
          ? 'rgba(214, 149, 83, 0.08)'
          : 'rgba(154, 91, 37, 0.06)',
      },
      '.cm-activeLineGutter': {
        backgroundColor: isDark
          ? 'rgba(214, 149, 83, 0.14)'
          : 'rgba(154, 91, 37, 0.11)',
        color: 'var(--lk-ink)',
      },
      '.cm-selectionBackground, ::selection': {
        backgroundColor: isDark
          ? 'rgba(214, 149, 83, 0.28) !important'
          : 'rgba(154, 91, 37, 0.2) !important',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: 'var(--lk-accent)',
        borderLeftWidth: '2px',
      },
      '.cm-placeholder': {
        color: 'var(--lk-ink-muted)',
        opacity: '0.7',
        fontStyle: 'italic',
      },
      '.cm-panels': {
        backgroundColor: 'var(--lk-surface)',
        color: 'var(--lk-ink)',
        borderBottom: '1px solid var(--lk-border)',
        zIndex: '10 !important',
      },
      '.cm-panels.cm-panels-bottom': {
        borderTop: '1px solid var(--lk-border)',
        borderBottom: 'none',
      },
    },
    { dark: isDark }
  );

  const highlightStyle = HighlightStyle.define([
    {
      tag: [lezerTags.heading1, lezerTags.heading2, lezerTags.heading3, lezerTags.heading],
      color: isDark ? '#E5A96A' : '#8B4A16',
      fontWeight: '700',
    },
    {
      tag: lezerTags.strong,
      fontWeight: '700',
      color: 'var(--lk-ink)',
    },
    {
      tag: lezerTags.emphasis,
      fontStyle: 'italic',
      color: 'var(--lk-ink)',
    },
    {
      tag: lezerTags.strikethrough,
      textDecoration: 'line-through',
      color: 'var(--lk-ink-muted)',
    },
    {
      tag: [lezerTags.link, lezerTags.url],
      color: isDark ? '#7DD3FC' : '#0369A1',
      textDecoration: 'underline',
    },
    {
      tag: [lezerTags.monospace, lezerTags.string],
      color: isDark ? '#86EFAC' : '#1E6B47',
    },
    {
      tag: [lezerTags.quote, lezerTags.meta, lezerTags.processingInstruction],
      color: 'var(--lk-ink-muted)',
    },
    {
      tag: [lezerTags.angleBracket, lezerTags.tagName, lezerTags.attributeName],
      color: isDark ? '#F5B971' : '#9A5B25',
    },
    {
      tag: lezerTags.keyword,
      color: isDark ? '#C4B5FD' : '#6D28D9',
    },
    {
      tag: lezerTags.comment,
      color: 'var(--lk-ink-muted)',
      fontStyle: 'italic',
    },
  ]);

  return [baseTheme, syntaxHighlighting(highlightStyle)];
}

function countLeadingStars(text: string): number {
  let count = 0;
  while (count < text.length && text[count] === '*') {
    count += 1;
  }
  return count;
}

function countTrailingStars(text: string): number {
  let count = 0;
  while (count < text.length && text[text.length - 1 - count] === '*') {
    count += 1;
  }
  return count;
}

function countStarsBefore(view: EditorView, pos: number): number {
  const start = Math.max(0, pos - 3);
  const slice = view.state.sliceDoc(start, pos);
  return countTrailingStars(slice);
}

function countStarsAfter(view: EditorView, pos: number): number {
  const end = Math.min(view.state.doc.length, pos + 3);
  const slice = view.state.sliceDoc(pos, end);
  return countLeadingStars(slice);
}

function toggleInlineFormat(
  view: EditorView,
  before: string,
  after: string,
  fallbackText: string
): void {
  const { from, to } = view.state.selection.main;
  const docLength = view.state.doc.length;
  const selected = view.state.sliceDoc(from, to);

  const isSingleStar = before === '*' && after === '*';
  const isDoubleStar = before === '**' && after === '**';

  // 1. Check if delimiters immediately surround the current selection
  if (from >= before.length && to + after.length <= docLength) {
    let isWrappedOutside = false;
    if (isSingleStar) {
      const beforeStars = countStarsBefore(view, from);
      const afterStars = countStarsAfter(view, to);
      isWrappedOutside = beforeStars % 2 === 1 && afterStars % 2 === 1;
    } else if (isDoubleStar) {
      const beforeStars = countStarsBefore(view, from);
      const afterStars = countStarsAfter(view, to);
      isWrappedOutside = beforeStars >= 2 && afterStars >= 2;
    } else {
      isWrappedOutside =
        view.state.sliceDoc(from - before.length, from) === before &&
        view.state.sliceDoc(to, to + after.length) === after;
    }

    if (isWrappedOutside) {
      view.dispatch({
        changes: [
          { from: from - before.length, to: from, insert: '' },
          { from: to, to: to + after.length, insert: '' },
        ],
        selection: EditorSelection.range(
          from - before.length,
          to - before.length
        ),
        scrollIntoView: true,
      });
      view.focus();
      return;
    }
  }

  // 2. Check if the selected text itself includes the opening and closing delimiters
  if (selected.length >= before.length + after.length) {
    let isWrappedInside = false;
    if (isSingleStar) {
      const leading = countLeadingStars(selected);
      const trailing = countTrailingStars(selected);
      isWrappedInside =
        selected.length > 2 && leading % 2 === 1 && trailing % 2 === 1;
    } else if (isDoubleStar) {
      const leading = countLeadingStars(selected);
      const trailing = countTrailingStars(selected);
      isWrappedInside = selected.length > 4 && leading >= 2 && trailing >= 2;
    } else {
      isWrappedInside =
        selected.startsWith(before) && selected.endsWith(after);
    }

    if (isWrappedInside) {
      const unwrapped = selected.slice(
        before.length,
        selected.length - after.length
      );
      view.dispatch({
        changes: { from, to, insert: unwrapped },
        selection: EditorSelection.range(from, from + unwrapped.length),
        scrollIntoView: true,
      });
      view.focus();
      return;
    }
  }

  // 3. Otherwise apply the inline formatting
  const inner = selected || fallbackText;
  const insert = `${before}${inner}${after}`;

  view.dispatch({
    changes: { from, to, insert },
    selection: EditorSelection.range(
      from + before.length,
      from + before.length + inner.length
    ),
    scrollIntoView: true,
  });
  view.focus();
}

type LinePrefixKind =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bulletList'
  | 'orderedList'
  | 'taskList'
  | 'blockquote';

const HEADING_PATTERN = /^(\s*)(#{1,6})\s+/;
const BLOCKQUOTE_PATTERN = /^(\s*)>\s?/;
const TASK_LIST_PATTERN = /^(\s*)[-*+]\s+\[[ xX]\]\s+/;
const BULLET_LIST_PATTERN = /^(\s*)[-*+]\s+(?!\[[ xX]\]\s+)/;
const ORDERED_LIST_PATTERN = /^(\s*)\d+\.\s+/;

function getHeadingPrefix(kind: 'h1' | 'h2' | 'h3'): string {
  if (kind === 'h1') return '# ';
  if (kind === 'h2') return '## ';
  return '### ';
}

function toggleLineFormat(
  view: EditorView,
  kind: LinePrefixKind,
  fallbackText: string
): void {
  const { from, to } = view.state.selection.main;
  const startLine = view.state.doc.lineAt(from);
  const endLine = view.state.doc.lineAt(to);

  const lineTexts: string[] = [];
  for (let lineNo = startLine.number; lineNo <= endLine.number; lineNo += 1) {
    lineTexts.push(view.state.doc.line(lineNo).text);
  }

  const isSingleEmptyLine =
    startLine.number === endLine.number &&
    from === to &&
    startLine.text.trim() === '';

  if (isSingleEmptyLine) {
    const prefix =
      kind === 'h1' || kind === 'h2' || kind === 'h3'
        ? getHeadingPrefix(kind)
        : kind === 'bulletList'
          ? '- '
          : kind === 'orderedList'
            ? '1. '
            : kind === 'taskList'
              ? '- [ ] '
              : '> ';
    const insert = `${prefix}${fallbackText}`;
    view.dispatch({
      changes: { from: startLine.from, to: startLine.to, insert },
      selection: EditorSelection.range(
        startLine.from + prefix.length,
        startLine.from + insert.length
      ),
      scrollIntoView: true,
    });
    view.focus();
    return;
  }

  let updatedLines: string[];

  if (kind === 'h1' || kind === 'h2' || kind === 'h3') {
    const targetHashes = kind === 'h1' ? '#' : kind === 'h2' ? '##' : '###';
    const targetPrefix = `${targetHashes} `;
    const allMatchSameHeading = lineTexts.every((line) => {
      const match = line.match(HEADING_PATTERN);
      return Boolean(match && match[2] === targetHashes);
    });

    updatedLines = lineTexts.map((line) => {
      if (allMatchSameHeading) {
        return line.replace(HEADING_PATTERN, '$1');
      }
      if (HEADING_PATTERN.test(line)) {
        return line.replace(HEADING_PATTERN, `$1${targetPrefix}`);
      }
      return `${targetPrefix}${line}`;
    });
  } else if (kind === 'blockquote') {
    const allMatchQuote = lineTexts.every((line) =>
      BLOCKQUOTE_PATTERN.test(line)
    );
    updatedLines = lineTexts.map((line) => {
      if (allMatchQuote) {
        return line.replace(BLOCKQUOTE_PATTERN, '$1');
      }
      if (BLOCKQUOTE_PATTERN.test(line)) {
        return line;
      }
      return `> ${line}`;
    });
  } else {
    const matchesTarget = (line: string): boolean => {
      if (kind === 'taskList') return TASK_LIST_PATTERN.test(line);
      if (kind === 'bulletList') return BULLET_LIST_PATTERN.test(line);
      return ORDERED_LIST_PATTERN.test(line);
    };

    const stripAnyListPrefix = (line: string): { indent: string; rest: string } => {
      if (TASK_LIST_PATTERN.test(line)) {
        const match = line.match(TASK_LIST_PATTERN)!;
        return { indent: match[1], rest: line.slice(match[0].length) };
      }
      if (BULLET_LIST_PATTERN.test(line)) {
        const match = line.match(BULLET_LIST_PATTERN)!;
        return { indent: match[1], rest: line.slice(match[0].length) };
      }
      if (ORDERED_LIST_PATTERN.test(line)) {
        const match = line.match(ORDERED_LIST_PATTERN)!;
        return { indent: match[1], rest: line.slice(match[0].length) };
      }
      const indentMatch = line.match(/^(\s*)/);
      const indent = indentMatch ? indentMatch[1] : '';
      return { indent, rest: line.slice(indent.length) };
    };

    const allMatchTarget = lineTexts.every(matchesTarget);

    updatedLines = lineTexts.map((line, index) => {
      const { indent, rest } = stripAnyListPrefix(line);
      if (allMatchTarget) {
        return `${indent}${rest}`;
      }
      const nextPrefix =
        kind === 'taskList'
          ? '- [ ] '
          : kind === 'bulletList'
            ? '- '
            : `${index + 1}. `;
      return `${indent}${nextPrefix}${rest}`;
    });
  }

  const insert = updatedLines.join('\n');
  const nextSelection =
    startLine.number === endLine.number
      ? EditorSelection.cursor(startLine.from + insert.length)
      : EditorSelection.range(startLine.from, startLine.from + insert.length);

  view.dispatch({
    changes: { from: startLine.from, to: endLine.to, insert },
    selection: nextSelection,
    scrollIntoView: true,
  });
  view.focus();
}

export const MarkdownCodeEditor = memo(
  forwardRef<MarkdownCodeEditorHandle, MarkdownCodeEditorProps>(
    function MarkdownCodeEditor(
      {
        value,
        initialValue = '',
        onChange,
        onDocChange,
        onScroll,
        onManualSave,
        readOnly = false,
        className = '',
      },
      ref
    ) {
      const { t, i18n } = useTranslation('editor');
      const { theme } = useTheme();

      const containerRef = useRef<HTMLDivElement | null>(null);
      const viewRef = useRef<EditorView | null>(null);

      const onChangeRef = useRef(onChange);
      const onDocChangeRef = useRef(onDocChange);
      const onScrollRef = useRef(onScroll);
      const onManualSaveRef = useRef(onManualSave);
      const tRef = useRef(t);
      const suppressChangeRef = useRef(false);
      const lastSyncedValueRef = useRef<string>(value ?? initialValue);

      const themeCompartmentRef = useRef(new Compartment());
      const phrasesCompartmentRef = useRef(new Compartment());
      const placeholderCompartmentRef = useRef(new Compartment());
      const readOnlyCompartmentRef = useRef(new Compartment());
      const ariaCompartmentRef = useRef(new Compartment());

      useEffect(() => {
        onChangeRef.current = onChange;
      }, [onChange]);

      useEffect(() => {
        onDocChangeRef.current = onDocChange;
      }, [onDocChange]);

      useEffect(() => {
        onScrollRef.current = onScroll;
      }, [onScroll]);

      useEffect(() => {
        onManualSaveRef.current = onManualSave;
      }, [onManualSave]);

      useEffect(() => {
        tRef.current = t;
      }, [t]);

  const applyFormat = (action: MarkdownFormatAction) => {
    const view = viewRef.current;
    if (!view || view.state.readOnly) return;

    const tr = tRef.current;
    const { from, to } = view.state.selection.main;
    const selected = view.state.sliceDoc(from, to);

    switch (action) {
      case 'h1':
        toggleLineFormat(view, 'h1', tr('toolbar.placeholders.heading'));
        return;
      case 'h2':
        toggleLineFormat(view, 'h2', tr('toolbar.placeholders.heading'));
        return;
      case 'h3':
        toggleLineFormat(view, 'h3', tr('toolbar.placeholders.heading'));
        return;
      case 'bold':
        toggleInlineFormat(view, '**', '**', tr('toolbar.placeholders.bold'));
        return;
      case 'italic':
        toggleInlineFormat(view, '*', '*', tr('toolbar.placeholders.italic'));
        return;
      case 'strikethrough':
        toggleInlineFormat(view, '~~', '~~', tr('toolbar.placeholders.strikethrough'));
        return;
      case 'underline':
        toggleInlineFormat(view, '<u>', '</u>', tr('toolbar.placeholders.underline'));
        return;
      case 'inlineCode':
        toggleInlineFormat(view, '`', '`', tr('toolbar.placeholders.inlineCode'));
        return;
      case 'bulletList':
        toggleLineFormat(view, 'bulletList', tr('toolbar.placeholders.listItem'));
        return;
      case 'orderedList':
        toggleLineFormat(view, 'orderedList', tr('toolbar.placeholders.listItem'));
        return;
      case 'taskList':
        toggleLineFormat(view, 'taskList', tr('toolbar.placeholders.taskItem'));
        return;
      case 'blockquote':
        toggleLineFormat(view, 'blockquote', tr('toolbar.placeholders.quote'));
        return;
      case 'link': {
        const label = selected || tr('toolbar.placeholders.linkText');
        const url = tr('toolbar.placeholders.linkUrl');
        const insert = `[${label}](${url})`;
        const urlStart = from + label.length + 3;
        view.dispatch({
          changes: { from, to, insert },
          selection: EditorSelection.range(urlStart, urlStart + url.length),
          scrollIntoView: true,
        });
        view.focus();
        return;
      }
      case 'image': {
        const alt = selected || tr('toolbar.placeholders.imageAlt');
        const url = tr('toolbar.placeholders.imageUrl');
        const insert = `![${alt}](${url})`;
        const urlStart = from + alt.length + 4;
        view.dispatch({
          changes: { from, to, insert },
          selection: EditorSelection.range(urlStart, urlStart + url.length),
          scrollIntoView: true,
        });
        view.focus();
        return;
      }
      case 'codeBlock': {
        const body = selected || tr('toolbar.placeholders.codeBlock');
        const prefix = from > 0 && view.state.sliceDoc(from - 1, from) !== '\n' ? '\n' : '';
        const insert = `${prefix}\`\`\`\n${body}\n\`\`\`\n`;
        const bodyStart = from + prefix.length + 4;
        view.dispatch({
          changes: { from, to, insert },
          selection: EditorSelection.range(bodyStart, bodyStart + body.length),
          scrollIntoView: true,
        });
        view.focus();
        return;
      }
      case 'table': {
        const col1 = tr('toolbar.placeholders.tableCol1');
        const col2 = tr('toolbar.placeholders.tableCol2');
        const cell1 = tr('toolbar.placeholders.tableCell1');
        const cell2 = tr('toolbar.placeholders.tableCell2');
        const prefix = from > 0 && view.state.sliceDoc(from - 1, from) !== '\n' ? '\n\n' : '';
        const tableSnippet = `${prefix}| ${col1} | ${col2} |\n| --- | --- |\n| ${cell1} | ${cell2} |\n`;
        view.dispatch({
          changes: { from, to, insert: tableSnippet },
          selection: EditorSelection.cursor(from + tableSnippet.length),
          scrollIntoView: true,
        });
        view.focus();
        return;
      }
      case 'horizontalRule': {
        const prefix = from > 0 && view.state.sliceDoc(from - 1, from) !== '\n' ? '\n\n' : '';
        const insert = `${prefix}---\n\n`;
        view.dispatch({
          changes: { from, to, insert },
          selection: EditorSelection.cursor(from + insert.length),
          scrollIntoView: true,
        });
        view.focus();
      }
    }
  };

  useImperativeHandle(
    ref,
    () => ({
      applyFormat,
      focus: () => viewRef.current?.focus(),
      requestMeasure: () => viewRef.current?.requestMeasure(),
      closeSearch: () => {
        if (viewRef.current) {
          closeSearchPanel(viewRef.current);
        }
      },
      getValue: () =>
        viewRef.current?.state.doc.toString() ?? lastSyncedValueRef.current,
      setValue: (nextValue: string) => {
        lastSyncedValueRef.current = nextValue;
        const view = viewRef.current;
        if (!view) return;
        const currentText = view.state.doc.toString();
        if (currentText === nextValue) return;
        suppressChangeRef.current = true;
        try {
          view.dispatch({
            changes: { from: 0, to: currentText.length, insert: nextValue },
          });
        } finally {
          suppressChangeRef.current = false;
        }
      },
      replaceLine: (lineIndex: number, nextLineText: string) => {
        const view = viewRef.current;
        if (!view) return;
        const lineNumber = lineIndex + 1;
        if (lineNumber < 1 || lineNumber > view.state.doc.lines) return;
        const line = view.state.doc.line(lineNumber);
        if (line.text === nextLineText) return;
        suppressChangeRef.current = true;
        try {
          view.dispatch({
            changes: { from: line.from, to: line.to, insert: nextLineText },
          });
        } finally {
          suppressChangeRef.current = false;
        }
      },
      getScrollInfo: (): EditorScrollInfo | null => {
        const view = viewRef.current;
        if (!view) return null;
        const scroller = view.scrollDOM;
        const scrollTop = scroller.scrollTop;
        const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        const totalLines = view.state.doc.lines;
        const activeLine = view.state.doc.lineAt(view.state.selection.main.head).number - 1;

        let topLine = 0;
        if (scrollTop <= 1) {
          topLine = 0;
        } else if (maxScroll > 0 && scrollTop >= maxScroll - 2) {
          topLine = Math.max(0, totalLines - 1);
        } else {
          const block = view.lineBlockAtHeight(scrollTop);
          const line = view.state.doc.lineAt(block.from);
          const frac =
            block.height > 0
              ? Math.max(0, Math.min(1, (scrollTop - block.top) / block.height))
              : 0;
          topLine = line.number - 1 + frac;
        }

        return {
          topLine,
          scrollTop,
          maxScroll,
          totalLines,
          activeLine,
        };
      },
      scrollToLine: (lineIndex: number, ratioFallback?: number) => {
        const view = viewRef.current;
        if (!view) return;
        const scroller = view.scrollDOM;
        const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        if (maxScroll <= 0) return;

        const totalLines = view.state.doc.lines;
        if (lineIndex <= 0) {
          scroller.scrollTop = 0;
          return;
        }
        if (lineIndex >= totalLines - 1) {
          scroller.scrollTop = maxScroll;
          return;
        }

        const floorLine = Math.floor(lineIndex);
        const frac = lineIndex - floorLine;
        const clampedLineNum = Math.min(totalLines, Math.max(1, floorLine + 1));
        try {
          const lineObj = view.state.doc.line(clampedLineNum);
          const block = view.lineBlockAt(lineObj.from);
          const targetTop = block.top + frac * block.height;
          scroller.scrollTop = Math.max(0, Math.min(maxScroll, targetTop));
        } catch {
          if (typeof ratioFallback === 'number') {
            scroller.scrollTop = Math.max(
              0,
              Math.min(maxScroll, ratioFallback * maxScroll)
            );
          }
        }
      },
      scrollToRatio: (ratio: number) => {
        const view = viewRef.current;
        if (!view) return;
        const scroller = view.scrollDOM;
        const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        const clamped = Math.max(0, Math.min(1, ratio));
        scroller.scrollTop = clamped * maxScroll;
      },
    }),
    []
  );

  // Mount CodeMirror 6 once; reconfigure theme, phrases, placeholder, and readOnly via Compartments
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialPhrases = tRef.current('codemirror.phrases', {
      returnObjects: true,
    }) as Record<string, string>;

    const state = EditorState.create({
      doc: value ?? initialValue,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        drawSelection(),
        indentUnit.of('  '),
        EditorState.tabSize.of(2),
        indentOnInput(),
        bracketMatching(),
        EditorView.lineWrapping,
        search({ top: true, caseSensitive: false }),
        markdown({ base: markdownLanguage, codeLanguages: languages }),
        keymap.of([
          {
            key: 'Mod-s',
            run: () => {
              onManualSaveRef.current?.();
              return true;
            },
          },
          {
            key: 'Mod-b',
            run: () => {
              applyFormat('bold');
              return true;
            },
          },
          {
            key: 'Mod-i',
            run: () => {
              applyFormat('italic');
              return true;
            },
          },
          ...searchKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          indentWithTab,
        ]),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged || suppressChangeRef.current) return;
          if (onChangeRef.current) {
            const nextText = update.state.doc.toString();
            lastSyncedValueRef.current = nextText;
            onChangeRef.current(nextText);
          }
          if (onDocChangeRef.current) {
            const activeLine =
              update.state.doc.lineAt(update.state.selection.main.head).number - 1;
            onDocChangeRef.current({
              length: update.state.doc.length,
              activeLine,
              totalLines: update.state.doc.lines,
            });
          }
        }),
        themeCompartmentRef.current.of(buildLorekeeperTheme(theme)),
        phrasesCompartmentRef.current.of(EditorState.phrases.of(initialPhrases)),
        placeholderCompartmentRef.current.of(
          cmPlaceholder(tRef.current('codemirror.placeholder'))
        ),
        readOnlyCompartmentRef.current.of([
          EditorState.readOnly.of(readOnly),
          EditorView.editable.of(!readOnly),
        ]),
        ariaCompartmentRef.current.of(
          EditorView.contentAttributes.of({
            'aria-label': tRef.current('codemirror.ariaLabel'),
          })
        ),
      ],
    });

    const view = new EditorView({
      state,
      parent: container,
    });
    viewRef.current = view;

    const handleDomScroll = () => {
      onScrollRef.current?.();
    };
    view.scrollDOM.addEventListener('scroll', handleDomScroll, { passive: true });

    return () => {
      view.scrollDOM.removeEventListener('scroll', handleDomScroll);
      view.destroy();
      viewRef.current = null;
    };
    // Intentionally mounted once per editor instance; dynamic props use Compartments
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reconfigure theme without losing text or cursor
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompartmentRef.current.reconfigure(buildLorekeeperTheme(theme)),
    });
  }, [theme]);

  // Reconfigure CodeMirror phrases, placeholder, and aria-label on language switch
  // without recreating the view, losing unsaved edits, or moving cursor
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const nextPhrases = t('codemirror.phrases', {
      returnObjects: true,
    }) as Record<string, string>;

    view.dispatch({
      effects: [
        phrasesCompartmentRef.current.reconfigure(
          EditorState.phrases.of(nextPhrases)
        ),
        placeholderCompartmentRef.current.reconfigure(
          cmPlaceholder(t('codemirror.placeholder'))
        ),
        ariaCompartmentRef.current.reconfigure(
          EditorView.contentAttributes.of({
            'aria-label': t('codemirror.ariaLabel'),
          })
        ),
      ],
    });
  }, [i18n.language, t]);

  // Reconfigure readOnly state
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: readOnlyCompartmentRef.current.reconfigure([
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
      ]),
    });
  }, [readOnly]);

  // Sync external document updates when controlled `value` prop is used
  useEffect(() => {
    if (value === undefined) return;
    if (value === lastSyncedValueRef.current) return;
    lastSyncedValueRef.current = value;
    const view = viewRef.current;
    if (!view) return;
    const currentText = view.state.doc.toString();
    if (value !== currentText) {
      suppressChangeRef.current = true;
      try {
        view.dispatch({
          changes: { from: 0, to: currentText.length, insert: value },
        });
      } finally {
        suppressChangeRef.current = false;
      }
    }
  }, [value]);

  return (
    <div
      ref={containerRef}
      className={`flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-paper focus-within:border-accent ${className}`}
    />
  );
    }
  )
);
