// Author: EuMuno (@eumuno)

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { getSignedCharacterAvatarUrl } from '../../services/storageService';

type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

interface CharacterAvatarProps {
  avatarPath: string | null | undefined;
  localPreviewUrl?: string | null;
  name: string;
  size?: AvatarSize;
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: 'h-9 w-9 text-sm rounded-full',
  md: 'h-12 w-12 text-lg rounded-xl',
  lg: 'h-20 w-20 text-2xl rounded-2xl',
  xl: 'h-32 w-32 sm:h-36 sm:w-36 text-4xl rounded-2xl',
};

export function CharacterAvatar({
  avatarPath,
  localPreviewUrl = null,
  name,
  size = 'md',
  className = '',
}: CharacterAvatarProps) {
  const { t } = useTranslation('characters');
  const { user } = useAuth();
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    setLoadFailed(false);
    if (localPreviewUrl) {
      setSignedUrl(null);
      return;
    }
    if (!avatarPath) {
      setSignedUrl(null);
      return;
    }

    let cancelled = false;
    void getSignedCharacterAvatarUrl(avatarPath, user?.id).then((url) => {
      if (!cancelled) {
        setSignedUrl(url);
        if (!url) {
          setLoadFailed(true);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [avatarPath, localPreviewUrl, user?.id]);

  const resolvedUrl = localPreviewUrl || signedUrl;
  const displayName = name.trim() || t('unnamed');
  const initial = (displayName[0] || '?').toUpperCase();
  const sizeClass = SIZE_CLASSES[size];

  if (resolvedUrl && !loadFailed) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden border border-border bg-surface-muted ${sizeClass} ${className}`}
      >
        <img
          src={resolvedUrl}
          alt={t('image.alt', { name: displayName })}
          onError={() => setLoadFailed(true)}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center border border-border/70 bg-accent-soft font-serif font-semibold text-accent ${sizeClass} ${className}`}
    >
      {initial}
    </div>
  );
}
