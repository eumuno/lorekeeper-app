// Author: EuMuno (@eumuno)

import { useRef, useState, type ChangeEvent } from 'react';
import { ImagePlus, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../contexts/ToastContext';
import {
  deleteCharacterAvatar,
  uploadCharacterAvatar,
  validateCharacterImageFile,
} from '../../services/storageService';
import { updateCharacterAvatarPath } from '../../services/characterService';
import { mapToErrorCode } from '../../utils/errorMapper';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CharacterAvatar } from './CharacterAvatar';

interface CharacterImageUploaderProps {
  userId: string;
  characterId: string | null;
  characterName: string;
  avatarPath: string | null;
  pendingPreviewUrl?: string | null;
  onAvatarPathChange: (nextPath: string | null) => void;
  onPendingFileSelect?: (file: File | null) => void;
  disabled?: boolean;
}

export function CharacterImageUploader({
  userId,
  characterId,
  characterName,
  avatarPath,
  pendingPreviewUrl = null,
  onAvatarPathChange,
  onPendingFileSelect,
  disabled = false,
}: CharacterImageUploaderProps) {
  const { t } = useTranslation(['characters', 'errors']);
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);

  const hasImage = Boolean(pendingPreviewUrl || avatarPath);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      validateCharacterImageFile(file);
    } catch (error) {
      const code = mapToErrorCode(error, 'image_upload');
      showToast(t(`errors:${code}`), 'error');
      return;
    }

    // For unsaved new characters, hold the validated file locally until save
    if (!characterId) {
      onPendingFileSelect?.(file);
      return;
    }

    setUploading(true);
    const previousPath = avatarPath;
    try {
      const uploadedPath = await uploadCharacterAvatar(userId, characterId, file);
      try {
        await updateCharacterAvatarPath(userId, characterId, uploadedPath);
      } catch (dbError) {
        // Roll back newly uploaded orphan if DB update fails
        await deleteCharacterAvatar(uploadedPath, { silent: true });
        throw dbError;
      }

      onAvatarPathChange(uploadedPath);
      showToast(t('characters:image.uploadedToast'));

      // Remove replaced image so no orphan remains in private storage
      if (previousPath && previousPath !== uploadedPath) {
        await deleteCharacterAvatar(previousPath, { silent: true });
      }
    } catch (error) {
      const code = mapToErrorCode(error, 'image_upload');
      showToast(t(`errors:${code}`), 'error');
    } finally {
      setUploading(false);
    }
  }

  async function handleConfirmRemove() {
    if (!characterId) {
      onPendingFileSelect?.(null);
      setConfirmRemoveOpen(false);
      return;
    }

    if (!avatarPath) {
      setConfirmRemoveOpen(false);
      return;
    }

    setRemoving(true);
    const pathToRemove = avatarPath;
    try {
      await updateCharacterAvatarPath(userId, characterId, null);
      await deleteCharacterAvatar(pathToRemove, { silent: true });
      onAvatarPathChange(null);
      showToast(t('characters:image.removedToast'));
      setConfirmRemoveOpen(false);
    } catch (error) {
      const code = mapToErrorCode(error, 'image_delete');
      showToast(t(`errors:${code}`), 'error');
    } finally {
      setRemoving(false);
    }
  }

  const busy = uploading || removing || disabled;

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <CharacterAvatar
        avatarPath={avatarPath}
        localPreviewUrl={pendingPreviewUrl}
        name={characterName}
        size="xl"
      />

      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-ink">
            {t('characters:sections.portrait')}
          </p>
          <p className="text-xs leading-relaxed text-ink-muted">
            {t('characters:image.requirements')}
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => void handleFileChange(event)}
          className="hidden"
          disabled={busy}
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-paper px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-muted disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden="true" />
            ) : hasImage ? (
              <RefreshCw className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            ) : (
              <ImagePlus className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            )}
            <span>
              {uploading
                ? t('characters:image.uploading')
                : hasImage
                  ? t('characters:image.replace')
                  : t('characters:image.upload')}
            </span>
          </button>

          {hasImage && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!characterId) {
                  onPendingFileSelect?.(null);
                } else {
                  setConfirmRemoveOpen(true);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-danger/30 bg-danger-soft/60 px-3 py-2 text-xs font-medium text-danger transition-colors hover:bg-danger-soft disabled:opacity-60"
            >
              {removing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {removing
                  ? t('characters:image.removing')
                  : t('characters:image.remove')}
              </span>
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmRemoveOpen}
        title={t('characters:image.removeConfirmTitle')}
        description={t('characters:image.removeConfirmDescription')}
        confirmLabel={t('characters:image.removeConfirmAction')}
        destructive
        busy={removing}
        onConfirm={() => void handleConfirmRemove()}
        onClose={() => setConfirmRemoveOpen(false)}
      />
    </div>
  );
}
