// Author: EuMuno (@eumuno)

import { useTheme } from '../../contexts/ThemeContext';

interface BrandLogoProps {
  variant?: 'full' | 'icon';
  surface?: 'auto' | 'dark' | 'light';
  className?: string;
  alt?: string;
}

/**
 * Renders the official Lorekeeper mark, automatically matching the surface
 * contrast (dark-background variant on dark surfaces, light-background variant
 * on light surfaces).
 */
export function BrandLogo({
  variant = 'full',
  surface = 'auto',
  className = 'h-10 w-auto',
  alt = 'Lorekeeper',
}: BrandLogoProps) {
  const { theme } = useTheme();
  const useDarkBgAsset =
    surface === 'dark' || (surface === 'auto' && theme === 'dark');

  const src =
    variant === 'full'
      ? useDarkBgAsset
        ? '/brand/logo-dark-bg.svg'
        : '/brand/logo-light-bg.svg'
      : useDarkBgAsset
        ? '/brand/icon-dark-bg.svg'
        : '/brand/icon-light-bg.svg';

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      draggable={false}
    />
  );
}
