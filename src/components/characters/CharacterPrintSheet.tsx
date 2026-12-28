// Author: EuMuno (@eumuno)

import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import type { SupportedLanguage } from '../../i18n/languages';
import { getSignedCharacterAvatarUrl } from '../../services/storageService';
import {
  EDITORIAL_SECTIONS,
  draftToCustomFieldsObject,
  type CharacterDraft,
  type ShortFieldKey,
} from '../../utils/characterDraft';
import { formatDateTime } from '../../utils/formatters';
import { renderSafeMarkdown } from '../../utils/markdownRenderer';

interface CharacterPrintSheetProps {
  draft: CharacterDraft;
  folderLabel: string | null;
  tagNames: string[];
  avatarPath: string | null;
  localPreviewUrl: string | null;
  language: SupportedLanguage;
}

// Name, nicknames and universe live in the header; the rest goes in the grid
const PRINT_IDENTITY_FIELDS: ShortFieldKey[] = [
  'age',
  'birth_date',
  'pronouns',
  'species',
  'nationality',
];

/**
 * Dedicated editorial print sheet for a character. It is hidden on screen and
 * only becomes visible through the `@media print` rules, always on a white
 * background with dark text regardless of the active app theme.
 */
export function CharacterPrintSheet({
  draft,
  folderLabel,
  tagNames,
  avatarPath,
  localPreviewUrl,
  language,
}: CharacterPrintSheetProps) {
  const { t } = useTranslation(['characters', 'export']);
  const { user } = useAuth();
  const [signedUrl, setSignedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (localPreviewUrl || !avatarPath) {
      setSignedUrl(null);
      return;
    }
    let cancelled = false;
    void getSignedCharacterAvatarUrl(avatarPath, user?.id).then((url) => {
      if (!cancelled) setSignedUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [avatarPath, localPreviewUrl, user?.id]);

  const imageUrl = localPreviewUrl || signedUrl;
  const displayName = draft.full_name.trim() || t('characters:unnamed');

  const identityFields = PRINT_IDENTITY_FIELDS.filter((key) =>
    Boolean(draft[key].trim())
  );

  const sections = EDITORIAL_SECTIONS.map((section) => ({
    ...section,
    filledFields: section.fields.filter((field) => Boolean(draft[field].trim())),
  })).filter((section) => section.filledFields.length > 0);

  const customEntries = useMemo(
    () => Object.entries(draftToCustomFieldsObject(draft.customFields)),
    [draft.customFields]
  );

  const notesHtml = useMemo(
    () =>
      draft.markdown_notes.trim()
        ? renderSafeMarkdown(draft.markdown_notes, { expandDetails: true })
        : '',
    [draft.markdown_notes]
  );

  const metaParts: Array<{ label: string; value: string }> = [];
  if (folderLabel) {
    metaParts.push({ label: t('characters:fields.folder'), value: folderLabel });
  }
  if (tagNames.length > 0) {
    metaParts.push({
      label: t('characters:fields.tags'),
      value: tagNames.join(', '),
    });
  }

  return (
    <section className="lk-print-sheet lk-char-print" lang={language}>
      <header className="lk-char-print-header">
        <div className="lk-char-print-heading">
          {draft.universe.trim() && (
            <p className="lk-char-print-eyebrow">{draft.universe.trim()}</p>
          )}
          <h1 className="lk-char-print-name">{displayName}</h1>
          {draft.nicknames.trim() && (
            <p className="lk-char-print-nick">{draft.nicknames.trim()}</p>
          )}
          {metaParts.length > 0 && (
            <dl className="lk-char-print-meta">
              {metaParts.map((part) => (
                <div key={part.label}>
                  <dt>{part.label}</dt>
                  <dd>{part.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {imageUrl && (
          <img
            className="lk-char-print-image"
            src={imageUrl}
            alt={t('characters:image.alt', { name: displayName })}
            loading="eager"
            decoding="sync"
          />
        )}
      </header>

      {identityFields.length > 0 && (
        <section className="lk-char-print-section">
          <h2 className="lk-char-print-heading2">
            {t('characters:sections.identity')}
          </h2>
          <dl className="lk-char-print-grid">
            {identityFields.map((key) => (
              <div key={key} className="lk-char-print-item">
                <dt>{t(`characters:fields.${key}`)}</dt>
                <dd>{draft[key].trim()}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {sections.map((section) => (
        <section key={section.id} className="lk-char-print-section">
          <h2 className="lk-char-print-heading2">
            {t(section.titleKey as 'characters:sections.appearancePersonality')}
          </h2>
          <div
            className={
              section.filledFields.length === 1
                ? 'lk-char-print-fields lk-char-print-fields--single'
                : 'lk-char-print-fields'
            }
          >
            {section.filledFields.map((field) => (
              <div key={field} className="lk-char-print-field">
                <h3>{t(`characters:fields.${field}`)}</h3>
                <p>{draft[field].trim()}</p>
              </div>
            ))}
          </div>
        </section>
      ))}

      {customEntries.length > 0 && (
        <section className="lk-char-print-section">
          <h2 className="lk-char-print-heading2">
            {t('characters:sections.customFields')}
          </h2>
          <dl className="lk-char-print-grid lk-char-print-grid--two">
            {customEntries.map(([label, value]) => (
              <div key={label} className="lk-char-print-item">
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {notesHtml && (
        <section className="lk-char-print-section lk-char-print-section--flow">
          <h2 className="lk-char-print-heading2">
            {t('characters:sections.markdownNotes')}
          </h2>
          <div
            className="lk-markdown-preview"
            // Output is strictly sanitized by DOMPurify with an explicit allowlist
            dangerouslySetInnerHTML={{ __html: notesHtml }}
          />
        </section>
      )}

      <footer className="lk-print-footer">
        <span>{t('export:pdf.exportedFrom')}</span>
        <span>{formatDateTime(new Date().toISOString(), language)}</span>
      </footer>
    </section>
  );
}
