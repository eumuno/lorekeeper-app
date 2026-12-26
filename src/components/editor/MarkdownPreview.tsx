// Author: EuMuno (@eumuno)

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { getActiveLanguage } from '../../i18n';
import { renderSafeMarkdown } from '../../utils/markdownRenderer';

interface MarkdownPreviewProps {
  content: string;
  className?: string;
  emptyText?: string;
}

export function MarkdownPreview({
  content,
  className = '',
  emptyText,
}: MarkdownPreviewProps) {
  const { t } = useTranslation('editor');
  const activeLanguage = getActiveLanguage();

  const sanitizedHtml = useMemo(() => renderSafeMarkdown(content), [content]);

  if (!content.trim()) {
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
      lang={activeLanguage}
      aria-label={t('preview.ariaLabel')}
      className={`lk-markdown-preview ${className}`}
      // Output is strictly sanitized by DOMPurify with an explicit allowlist
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  );
}
