// Author: EuMuno (@eumuno)

import { memo, useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { getActiveLanguage } from '../../i18n';
import { renderSafeMarkdown } from '../../utils/markdownRenderer';

interface MarkdownPreviewProps {
  content: string;
  className?: string;
  emptyText?: string;
  /**
   * When true, includes safe `data-source-line` markers on rendered blocks so
   * split-view scroll sync can align raw source lines with preview blocks.
   */
  includeSourceLines?: boolean;
  /**
   * Optional handler invoked when a task-list checkbox is toggled in preview.
   * When omitted, checkboxes remain visible but disabled (read-only mode).
   */
  onToggleTask?: (lineIndex: number, checked: boolean) => void;
}

export const MarkdownPreview = memo(function MarkdownPreview({
  content,
  className = '',
  emptyText,
  includeSourceLines = false,
  onToggleTask,
}: MarkdownPreviewProps) {
  const { t } = useTranslation('editor');
  const activeLanguage = getActiveLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onToggleTaskRef = useRef(onToggleTask);
  const deferredContent = useDeferredValue(content);

  useEffect(() => {
    onToggleTaskRef.current = onToggleTask;
  }, [onToggleTask]);

  const hasContent = Boolean(deferredContent.trim());
  const isInteractive = Boolean(onToggleTask);
  const sanitizedHtml = useMemo(
    () =>
      renderSafeMarkdown(deferredContent, {
        interactiveTasks: isInteractive,
        includeSourceLines,
      }),
    [deferredContent, isInteractive, includeSourceLines]
  );

  // Use a native DOM `change` listener because React's synthetic `onChange` on a
  // container <div> does not fire for <input> elements injected via dangerouslySetInnerHTML.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !isInteractive) return;

    function handleNativeChange(event: Event) {
      const handler = onToggleTaskRef.current;
      if (!handler) return;

      const target = event.target;
      if (
        !(target instanceof HTMLInputElement) ||
        target.type !== 'checkbox' ||
        !target.classList.contains('lk-task-checkbox') ||
        !target.closest('li.lk-task-item')
      ) {
        return;
      }

      const lineAttr = target.getAttribute('data-task-line');
      if (lineAttr === null || !/^\d+$/.test(lineAttr)) return;

      const lineIndex = Number.parseInt(lineAttr, 10);
      // Brief pop feedback on the toggled task checkbox
      target.classList.remove('lk-task-pop');
      void target.offsetWidth;
      target.classList.add('lk-task-pop');
      handler(lineIndex, target.checked);
    }

    container.addEventListener('change', handleNativeChange);
    return () => {
      container.removeEventListener('change', handleNativeChange);
    };
  }, [isInteractive, hasContent]);

  if (!hasContent) {
    return (
      <div
        className={`flex min-h-[20rem] items-center justify-center rounded-xl border border-dashed border-border/80 bg-paper/40 p-8 text-center text-sm text-ink-muted ${className}`}
      >
        <p className="max-w-sm leading-relaxed">
          {emptyText ?? t('preview.empty')}
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      lang={activeLanguage}
      aria-label={t('preview.ariaLabel')}
      className={`lk-markdown-preview ${className}`}
      // Output is strictly sanitized by DOMPurify with an explicit allowlist
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  );
});
