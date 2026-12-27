// Author: EuMuno (@eumuno)

import { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  History,
  Loader2,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { getActiveLanguage } from '../../i18n';
import {
  listDocumentVersions,
  saveDocumentVersionSnapshot,
} from '../../services/documentVersionService';
import type { DocumentVersion } from '../../types/library';
import {
  countWords,
  formatDateTime,
  formatNumber,
  formatRelativeTime,
} from '../../utils/formatters';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { MarkdownPreview } from './MarkdownPreview';
import { useExitTransition } from '../../hooks/useExitTransition';

interface VersionHistoryModalProps {
  open: boolean;
  documentId: string;
  currentTitle: string;
  currentContent: string;
  readOnly?: boolean;
  onClose: () => void;
  onRestoreVersion: (version: DocumentVersion) => Promise<boolean>;
}

export function VersionHistoryModal({
  open,
  documentId,
  currentTitle,
  currentContent,
  readOnly = false,
  onClose,
  onRestoreVersion,
}: VersionHistoryModalProps) {
  const { t } = useTranslation(['editor', 'documents', 'common']);
  const { render, closing } = useExitTransition(open);
  const { user } = useAuth();
  const { showToast } = useToast();
  const activeLanguage = getActiveLanguage();

  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [creatingSnapshot, setCreatingSnapshot] = useState(false);
  const [confirmVersion, setConfirmVersion] = useState<DocumentVersion | null>(null);
  const [restoring, setRestoring] = useState(false);

  const loadVersions = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const list = await listDocumentVersions(user.id, documentId);
      setVersions(list);
      setSelectedId((prev) =>
        prev && list.some((v) => v.id === prev) ? prev : (list[0]?.id ?? null)
      );
    } catch {
      showToast(t('editor:versions.loadError'), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, documentId, showToast, t]);

  useEffect(() => {
    if (!open) return;
    void loadVersions();
  }, [open, loadVersions]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !confirmVersion && !restoring) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, confirmVersion, restoring, onClose]);

  if (!render) return null;

  const selectedVersion =
    versions.find((item) => item.id === selectedId) ?? null;

  async function handleCreateSnapshot() {
    if (!user || creatingSnapshot) return;
    setCreatingSnapshot(true);
    try {
      await saveDocumentVersionSnapshot(
        user.id,
        documentId,
        currentTitle,
        currentContent
      );
      showToast(t('editor:versions.snapshotSavedToast'));
      await loadVersions();
    } catch {
      showToast(t('editor:versions.saveError'), 'error');
    } finally {
      setCreatingSnapshot(false);
    }
  }

  async function handleConfirmRestore() {
    if (!confirmVersion || restoring) return;
    setRestoring(true);
    try {
      const ok = await onRestoreVersion(confirmVersion);
      setConfirmVersion(null);
      if (ok) {
        onClose();
      }
    } finally {
      setRestoring(false);
    }
  }

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
      data-closing={closing || undefined}
        aria-labelledby="version-history-title"
        className="lk-overlay-anim fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[1px] sm:p-6"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !restoring) {
            onClose();
          }
        }}
      >
        <div data-closing={closing || undefined}
        className="lk-modal-anim flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <History className="h-4.5 w-4.5 text-accent" aria-hidden="true" />
                <h2
                  id="version-history-title"
                  className="font-serif text-lg font-semibold text-ink"
                >
                  {t('editor:versions.title')}
                </h2>
                {!loading && versions.length > 0 && (
                  <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-ink-muted">
                    {t('editor:versions.count', { count: versions.length })}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-ink-muted">
                {t('editor:versions.subtitle')}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {!readOnly && (
                <button
                  type="button"
                  disabled={creatingSnapshot || restoring}
                  onClick={() => void handleCreateSnapshot()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-paper px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-muted disabled:opacity-50"
                >
                  {creatingSnapshot ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  )}
                  <span>{t('editor:versions.createSnapshot')}</span>
                </button>
              )}
              <button
                type="button"
                disabled={restoring}
                onClick={onClose}
                aria-label={t('common:actions.close')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Body */}
          {loading ? (
            <div className="flex min-h-[20rem] items-center justify-center">
              <div className="flex items-center gap-2 text-sm text-ink-muted">
                <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
                <span>{t('editor:versions.loading')}</span>
              </div>
            </div>
          ) : versions.length === 0 ? (
            <div className="flex min-h-[18rem] flex-col items-center justify-center p-8 text-center">
              <Clock className="h-9 w-9 text-ink-muted/60" aria-hidden="true" />
              <h3 className="mt-3 font-serif text-base font-semibold text-ink">
                {t('editor:versions.emptyTitle')}
              </h3>
              <p className="mt-1 max-w-sm text-sm text-ink-muted">
                {t('editor:versions.emptyDescription')}
              </p>
            </div>
          ) : (
            <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-border md:grid-cols-[260px_1fr] md:divide-x md:divide-y-0">
              {/* Version list */}
              <div className="max-h-56 overflow-y-auto bg-paper/40 p-2 md:max-h-none">
                <ul className="space-y-1">
                  {versions.map((version) => {
                    const isSelected = version.id === selectedId;
                    const words = countWords(version.content);
                    return (
                      <li key={version.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(version.id)}
                          className={`w-full rounded-xl px-3 py-2.5 text-left transition-colors ${
                            isSelected
                              ? 'border border-accent/40 bg-accent-soft/70 text-ink'
                              : 'border border-transparent hover:bg-surface-muted/80'
                          }`}
                        >
                          <p className="truncate text-xs font-semibold text-ink">
                            {version.title.trim() ||
                              t('editor:versions.untitledVersion')}
                          </p>
                          <p className="mt-0.5 text-[11px] text-ink-muted">
                            {formatRelativeTime(version.created_at, activeLanguage)}
                          </p>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-ink-muted/85">
                            <span>
                              {formatDateTime(version.created_at, activeLanguage)}
                            </span>
                            <span>
                              {t('documents:wordCount', { count: words }).replace(
                                String(words),
                                formatNumber(words, activeLanguage)
                              )}
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Selected version preview */}
              <div className="flex min-h-0 flex-col overflow-hidden">
                {selectedVersion ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-surface px-5 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-serif text-base font-semibold text-ink">
                          {selectedVersion.title.trim() ||
                            t('editor:versions.untitledVersion')}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {formatDateTime(
                            selectedVersion.created_at,
                            activeLanguage
                          )}
                        </p>
                      </div>
                      {!readOnly && (
                        <button
                          type="button"
                          disabled={restoring}
                          onClick={() => setConfirmVersion(selectedVersion)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
                        >
                          {restoring ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{t('editor:versions.restoreButton')}</span>
                        </button>
                      )}
                    </div>
                    <div className="flex-1 overflow-y-auto p-5">
                      <MarkdownPreview content={selectedVersion.content} />
                    </div>
                  </>
                ) : (
                  <div className="flex flex-1 items-center justify-center p-6 text-sm text-ink-muted">
                    {t('editor:versions.selectHint')}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmVersion)}
        title={t('editor:versions.restoreConfirmTitle')}
        description={t('editor:versions.restoreConfirmDescription', {
          time: confirmVersion
            ? formatDateTime(confirmVersion.created_at, activeLanguage)
            : '',
        })}
        confirmLabel={t('editor:versions.restoreConfirmAction')}
        busy={restoring}
        onConfirm={handleConfirmRestore}
        onClose={() => setConfirmVersion(null)}
      />
    </>
  );
}
