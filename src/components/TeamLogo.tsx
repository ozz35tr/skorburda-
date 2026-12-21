import { useState } from 'react';

interface TeamLogoProps {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'team' | 'league';
}

function getSafeUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function getInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '—';
  if (words.length === 1) return words[0].slice(0, 2).toLocaleUpperCase('tr-TR');
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toLocaleUpperCase('tr-TR');
}

const SIZE_CLASSES = {
  sm: 'w-5 h-5 text-[10px]',
  md: 'w-6 h-6 text-[11px]',
  lg: 'w-11 h-11 text-sm',
};

export function TeamLogo({ src, name, size = 'md', variant = 'team' }: TeamLogoProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = getSafeUrl(src);

  if (!safeSrc || failed) {
    return (
      <span
        aria-hidden="true"
        className={`${SIZE_CLASSES[size]} inline-flex items-center justify-center shrink-0 font-semibold select-none ${
          variant === 'league'
            ? 'rounded bg-neutral-200/80 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
            : 'rounded-full bg-neutral-100 dark:bg-neutral-800/90 text-neutral-700 dark:text-neutral-200 border border-neutral-200/80 dark:border-neutral-700/70'
        }`}
      >
        {getInitials(name)}
      </span>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={`${name} logosu`}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${SIZE_CLASSES[size]} shrink-0 object-contain`}
    />
  );
}
