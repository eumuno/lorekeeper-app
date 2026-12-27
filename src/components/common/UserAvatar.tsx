// Author: EuMuno (@eumuno)

import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { getSignedCharacterAvatarUrl } from '../../services/storageService';
import { useTheme } from '../../contexts/ThemeContext';

interface UserAvatarProps {
  avatarPath: string | null | undefined;
  username: string;
  size?: 'sm' | 'md' | 'lg';
  surface?: 'auto' | 'dark' | 'light';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
  lg: 'h-16 w-16',
};

export function UserAvatar({
  avatarPath,
  username,
  size = 'md',
  surface = 'auto',
  className = '',
}: UserAvatarProps) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);

    if (!avatarPath) {
      setSignedUrl(null);
      return;
    }

    void getSignedCharacterAvatarUrl(avatarPath, user?.id).then((url) => {
      if (active) {
        setSignedUrl(url);
      }
    });

    return () => {
      active = false;
    };
  }, [avatarPath, user?.id]);

  const useDarkFallback =
    surface === 'dark' || (surface === 'auto' && theme === 'dark');

  const borderClass =
    surface === 'dark'
      ? 'border-[#3A3A3A] bg-[#222222]'
      : 'border-border bg-surface-muted';

  if (signedUrl && !failed) {
    return (
      <img
        src={signedUrl}
        alt={username ? `@${username}` : 'Lorekeeper'}
        onError={() => setFailed(true)}
        className={`shrink-0 rounded-full border object-cover ${borderClass} ${SIZE_CLASSES[size]} ${className}`}
      />
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full border p-1 ${borderClass} ${SIZE_CLASSES[size]} ${className}`}
      aria-hidden="true"
    >
      <img
        src={useDarkFallback ? '/brand/icon-dark-bg.svg' : '/brand/icon-light-bg.svg'}
        alt=""
        className="h-full w-full object-contain"
        draggable={false}
      />
    </div>
  );
}
