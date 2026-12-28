// Author: EuMuno (@eumuno)

import { memo } from 'react';
import {
  Bold,
  Code,
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Lock,
  Minus,
  Quote,
  Strikethrough,
  Table,
  Underline,
  Unlock,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { MarkdownFormatAction } from './MarkdownCodeEditor';

interface EditorToolbarProps {
  onAction: (action: MarkdownFormatAction) => void;
  disabled?: boolean;
  showScrollSync?: boolean;
  scrollSyncEnabled?: boolean;
  onToggleScrollSync?: () => void;
}

interface ToolbarItem {
  action: MarkdownFormatAction;
  labelKey:
    | 'toolbar.heading1'
    | 'toolbar.heading2'
    | 'toolbar.heading3'
    | 'toolbar.bold'
    | 'toolbar.italic'
    | 'toolbar.strikethrough'
    | 'toolbar.underline'
    | 'toolbar.bulletList'
    | 'toolbar.orderedList'
    | 'toolbar.taskList'
    | 'toolbar.blockquote'
    | 'toolbar.link'
    | 'toolbar.image'
    | 'toolbar.table'
    | 'toolbar.inlineCode'
    | 'toolbar.codeBlock'
    | 'toolbar.horizontalRule';
  icon: LucideIcon;
}

const TOOLBAR_GROUPS: ToolbarItem[][] = [
  [
    { action: 'h1', labelKey: 'toolbar.heading1', icon: Heading1 },
    { action: 'h2', labelKey: 'toolbar.heading2', icon: Heading2 },
    { action: 'h3', labelKey: 'toolbar.heading3', icon: Heading3 },
  ],
  [
    { action: 'bold', labelKey: 'toolbar.bold', icon: Bold },
    { action: 'italic', labelKey: 'toolbar.italic', icon: Italic },
    { action: 'strikethrough', labelKey: 'toolbar.strikethrough', icon: Strikethrough },
    { action: 'underline', labelKey: 'toolbar.underline', icon: Underline },
  ],
  [
    { action: 'bulletList', labelKey: 'toolbar.bulletList', icon: List },
    { action: 'orderedList', labelKey: 'toolbar.orderedList', icon: ListOrdered },
    { action: 'taskList', labelKey: 'toolbar.taskList', icon: ListChecks },
    { action: 'blockquote', labelKey: 'toolbar.blockquote', icon: Quote },
  ],
  [
    { action: 'link', labelKey: 'toolbar.link', icon: Link2 },
    { action: 'image', labelKey: 'toolbar.image', icon: ImageIcon },
    { action: 'table', labelKey: 'toolbar.table', icon: Table },
  ],
  [
    { action: 'inlineCode', labelKey: 'toolbar.inlineCode', icon: Code },
    { action: 'codeBlock', labelKey: 'toolbar.codeBlock', icon: FileCode2 },
    { action: 'horizontalRule', labelKey: 'toolbar.horizontalRule', icon: Minus },
  ],
];

export const EditorToolbar = memo(function EditorToolbar({
  onAction,
  disabled = false,
  showScrollSync = false,
  scrollSyncEnabled = true,
  onToggleScrollSync,
}: EditorToolbarProps) {
  const { t } = useTranslation('editor');

  const scrollSyncLabel = scrollSyncEnabled
    ? t('toolbar.scrollSyncOn')
    : t('toolbar.scrollSyncOff');

  return (
    <div
      role="toolbar"
      aria-label={t('toolbar.ariaLabel')}
      className="lk-toolbar-scroll flex flex-nowrap items-center gap-0.5 overflow-x-auto rounded-xl border border-border bg-surface-muted/70 px-1.5 py-1 sm:flex-wrap sm:gap-1 sm:overflow-visible sm:px-2 sm:py-1.5"
    >
      {TOOLBAR_GROUPS.map((group, groupIndex) => (
        <div key={groupIndex} className="flex shrink-0 items-center gap-0.5">
          {groupIndex > 0 && (
            <span
              aria-hidden="true"
              className="mx-1 h-4 w-px shrink-0 bg-border"
            />
          )}
          {group.map((item) => {
            const Icon = item.icon;
            const label = t(item.labelKey);
            return (
              <button
                key={item.action}
                type="button"
                disabled={disabled}
                onMouseDown={(event) => {
                  // Keep editor selection active when clicking toolbar buttons
                  event.preventDefault();
                }}
                onClick={() => onAction(item.action)}
                title={label}
                aria-label={label}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface hover:text-ink active:bg-surface disabled:cursor-not-allowed disabled:opacity-45 sm:h-8 sm:w-8"
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      ))}

      {showScrollSync && onToggleScrollSync && (
        <div className="ml-auto flex shrink-0 items-center pl-1">
          <span
            aria-hidden="true"
            className="mr-1.5 h-4 w-px shrink-0 bg-border"
          />
          <button
            type="button"
            aria-pressed={scrollSyncEnabled}
            onMouseDown={(event) => {
              // Keep editor selection active when toggling scroll sync
              event.preventDefault();
            }}
            onClick={onToggleScrollSync}
            title={scrollSyncLabel}
            aria-label={scrollSyncLabel}
            className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors sm:h-8 ${
              scrollSyncEnabled
                ? 'border-accent/40 bg-accent-soft text-ink shadow-2xs hover:bg-accent-soft/80'
                : 'border-transparent text-ink-muted hover:bg-surface hover:text-ink'
            }`}
          >
            {scrollSyncEnabled ? (
              <Lock className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
            ) : (
              <Unlock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="hidden xl:inline">{t('toolbar.scrollSyncShort')}</span>
          </button>
        </div>
      )}
    </div>
  );
});
