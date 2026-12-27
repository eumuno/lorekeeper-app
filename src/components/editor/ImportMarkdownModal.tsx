// Author: EuMuno (@eumuno)

import { DOCUMENT_TITLE_MAX_LENGTH, limitLabelInput } from '../../utils/textLimits';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  FileText,
  FileUp,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  MarkdownImportError,
  readMarkdownFile,
  type MarkdownImportErrorCode,
  type ParsedMarkdownFile,
} from '../../utils/documentExport';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useExitTransition } from '../../hooks/useExitTransition';

export type ImportDestination = 'new' | 'replace';

interface ImportMarkdownModalProps {
  open: boolean;
  allowReplaceCurrent?: boolean;
  currentDocumentTitle?: string;
  onClose: () => void;
  onImport: (payload: {
    destination: ImportDestination;
    title: string;
    content: string;
  }) => Promise<boolean>;
}

export function ImportMarkdownModal({
  open,
  allowReplaceCurrent = false,
  currentDocumentTitle = '',
  onClose,
  onImport,
}: ImportMarkdownModalProps) {
  const { t } = useTranslation(['export', 'documents', 'common']);
  const { render, closing } = useExitTransition(open);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const readRequestSeqRef = useRef(0);

  const [parsed, setParsed] = useState<ParsedMarkdownFile | null>(null);
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState<ImportDestination>('new');
  const [dragActive, setDragActive] = useState(false);
  const [errorCode, setErrorCode] = useState<MarkdownImportErrorCode | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);

  useEffect(() => {
    readRequestSeqRef.current += 1;
    if (!open) return;
    setParsed(null);
    setTitle('');
    setDestination('new');
    setDragActive(false);
    setErrorCode(null);
    setSubmitting(false);
    setConfirmOverwriteOpen(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submitting && !confirmOverwriteOpen) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, confirmOverwriteOpen, onClose]);

  if (!render) return null;

  async function handleFileSelected(file: File | null | undefined) {
    if (!file) return;
    const requestId = ++readRequestSeqRef.current;
    setErrorCode(null);
    try {
      const result = await readMarkdownFile(file);
      if (requestId !== readRequestSeqRef.current) return;
      setParsed(result);
      setTitle(result.suggestedTitle);
    } catch (error) {
      if (requestId !== readRequestSeqRef.current) return;
      setParsed(null);
      if (error instanceof MarkdownImportError) {
        setErrorCode(error.code);
      } else {
        setErrorCode('readFailed');
      }
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    const droppedFile = event.dataTransfer.files?.[0];
    void handleFileSelected(droppedFile);
  }

  async function executeImport() {
    if (!parsed || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onImport({
        destination,
        title: title.trim() || parsed.suggestedTitle,
        content: parsed.content,
      });
      setConfirmOverwriteOpen(false);
      if (ok) {
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handlePrimarySubmit() {
    if (!parsed || submitting) return;
    if (destination === 'replace' && allowReplaceCurrent) {
      setConfirmOverwriteOpen(true);
      return;
    }
    void executeImport();
  }

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
      data-closing={closing || undefined}
        aria-labelledby="import-md-title"
        className="lk-overlay-anim fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[1px] sm:p-6"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !submitting) {
            onClose();
          }
        }}
      >
        <div data-closing={closing || undefined}
        className="lk-modal-anim flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <div className="flex items-center gap-2">
                <FileUp className="h-4.5 w-4.5 text-accent" aria-hidden="true" />
                <h2
                  id="import-md-title"
                  className="font-serif text-lg font-semibold text-ink"
                >
                  {t('export:import.modalTitle')}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-ink-muted">
                {t('export:import.modalSubtitle')}
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              aria-label={t('common:actions.close')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Body */}
          <div className="space-y-4 overflow-y-auto p-5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.markdown,text/markdown,text/plain"
              className="hidden"
              onChange={(event) => {
                const selected = event.target.files?.[0];
                void handleFileSelected(selected);
                event.target.value = '';
              }}
            />

            {/* Dropzone */}
            {!parsed ? (
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                  dragActive
                    ? 'border-accent bg-accent-soft/60'
                    : 'border-border bg-paper/60 hover:border-accent/60 hover:bg-paper'
                }`}
              >
                <Upload
                  className="h-8 w-8 text-accent"
                  aria-hidden="true"
                />
                <p className="mt-3 text-sm font-medium text-ink">
                  {dragActive
                    ? t('export:import.dropzoneActive')
                    : t('export:import.dropzoneTitle')}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  {t('export:import.dropzoneSubtitle')}
                </p>
                <p className="mt-3 text-[11px] text-ink-muted/85">
                  {t('export:import.acceptedFormats')}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Selected file summary */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-paper/70 px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileText
                      className="h-4.5 w-4.5 shrink-0 text-accent"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-ink-muted">
                        {t('export:import.fileSelected')}
                      </p>
                      <p className="truncate text-sm font-medium text-ink">
                        {parsed.fileName}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => fileInputRef.current?.click()}
                    className="shrink-0 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
                  >
                    {t('export:import.chooseAnother')}
                  </button>
                </div>

                {/* Title input */}
                <div>
                  <label
                    htmlFor="import-doc-title"
                    className="block text-xs font-medium text-ink"
                  >
                    {t('export:import.documentTitleLabel')}
                  </label>
                  <input
                    id="import-doc-title"
                    type="text"
                    maxLength={DOCUMENT_TITLE_MAX_LENGTH}
                    value={title}
                    onChange={(event) => setTitle(limitLabelInput(event.target.value, title, DOCUMENT_TITLE_MAX_LENGTH))}
                    placeholder={t('export:import.documentTitlePlaceholder')}
                    className="mt-1.5 w-full rounded-lg border border-border bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none"
                  />
                </div>

                {/* Destination options */}
                {allowReplaceCurrent && (
                  <fieldset className="space-y-2">
                    <legend className="text-xs font-medium text-ink">
                      {t('export:import.destinationLabel')}
                    </legend>
                    <label
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                        destination === 'new'
                          ? 'border-accent bg-accent-soft/50'
                          : 'border-border bg-paper/50 hover:bg-surface-muted/60'
                      }`}
                    >
                      <input
                        type="radio"
                        name="import-destination"
                        checked={destination === 'new'}
                        onChange={() => setDestination('new')}
                        className="mt-0.5 accent-accent"
                      />
                      <div>
                        <p className="text-xs font-semibold text-ink">
                          {t('export:import.createNewOption')}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          {t('export:import.createNewHint')}
                        </p>
                      </div>
                    </label>

                    <label
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                        destination === 'replace'
                          ? 'border-accent bg-accent-soft/50'
                          : 'border-border bg-paper/50 hover:bg-surface-muted/60'
                      }`}
                    >
                      <input
                        type="radio"
                        name="import-destination"
                        checked={destination === 'replace'}
                        onChange={() => setDestination('replace')}
                        className="mt-0.5 accent-accent"
                      />
                      <div>
                        <p className="text-xs font-semibold text-ink">
                          {t('export:import.replaceCurrentOption')}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          {t('export:import.replaceCurrentHint')}
                        </p>
                      </div>
                    </label>
                  </fieldset>
                )}

                {/* Raw snippet preview */}
                <div>
                  <p className="text-xs font-medium text-ink">
                    {t('export:import.previewLabel')}
                  </p>
                  <pre className="mt-1.5 max-h-40 overflow-auto rounded-xl border border-border bg-paper/80 p-3 font-mono text-xs leading-relaxed text-ink-muted whitespace-pre-wrap">
                    {parsed.content.slice(0, 1500)}
                    {parsed.content.length > 1500 ? '\n…' : ''}
                  </pre>
                </div>
              </div>
            )}

            {/* Validation / read error */}
            {errorCode && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-danger/35 bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t(`export:import.errors.${errorCode}`)}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-border bg-surface-muted/40 px-5 py-3.5">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
            >
              {t('common:actions.cancel')}
            </button>
            <button
              type="button"
              disabled={!parsed || submitting}
              onClick={handlePrimarySubmit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {submitting && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? t('export:import.importingButton')
                  : t('export:import.importButton')}
              </span>
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOverwriteOpen}
        title={t('export:import.overwriteConfirmTitle')}
        description={t('export:import.overwriteConfirmDescription', {
          title: currentDocumentTitle.trim() || t('documents:untitled'),
        })}
        confirmLabel={t('export:import.overwriteConfirmAction')}
        destructive
        busy={submitting}
        onConfirm={executeImport}
        onClose={() => setConfirmOverwriteOpen(false)}
      />
    </>
  );
}
