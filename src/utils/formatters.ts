// Author: EuMuno (@eumuno)

import type { SupportedLanguage } from '../i18n/languages';

/**
 * Formats a date using Intl.DateTimeFormat according to the active locale.
 */
export function formatDate(
  value: string | Date,
  language: SupportedLanguage,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }
): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(language, options).format(date);
}

/**
 * Formats a full date and time string for tooltips and metadata.
 */
export function formatDateTime(
  value: string | Date,
  language: SupportedLanguage
): string {
  return formatDate(value, language, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

const RELATIVE_TIME_DIVISIONS: Array<{
  amount: number;
  unit: Intl.RelativeTimeFormatUnit;
}> = [
  { amount: 60, unit: 'second' },
  { amount: 60, unit: 'minute' },
  { amount: 24, unit: 'hour' },
  { amount: 7, unit: 'day' },
  { amount: 4.34524, unit: 'week' },
  { amount: 12, unit: 'month' },
  { amount: Number.POSITIVE_INFINITY, unit: 'year' },
];

/**
 * Formats a timestamp relative to now using Intl.RelativeTimeFormat
 * (e.g. "5 minutes ago" / "há 5 minutos").
 */
export function formatRelativeTime(
  value: string | Date,
  language: SupportedLanguage,
  now: Date = new Date()
): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';

  const formatter = new Intl.RelativeTimeFormat(language, {
    numeric: 'auto',
    style: 'long',
  });

  let duration = (date.getTime() - now.getTime()) / 1000;

  // Treat differences under 45 seconds as "now" / "agora"
  if (Math.abs(duration) < 45) {
    return formatter.format(0, 'second');
  }

  for (const division of RELATIVE_TIME_DIVISIONS) {
    if (Math.abs(duration) < division.amount) {
      return formatter.format(Math.round(duration), division.unit);
    }
    duration /= division.amount;
  }

  return formatDate(date, language);
}

/**
 * Formats a number according to the active locale using Intl.NumberFormat.
 */
export function formatNumber(
  value: number,
  language: SupportedLanguage,
  options?: Intl.NumberFormatOptions
): string {
  return new Intl.NumberFormat(language, options).format(value);
}

/**
 * Creates a locale-aware, accent-insensitive Collator with natural numeric sorting.
 */
export function createLocalizedCollator(
  language: SupportedLanguage
): Intl.Collator {
  return new Intl.Collator(language, {
    sensitivity: 'base',
    numeric: true,
  });
}

/**
 * Compares two strings using Intl.Collator for the active locale.
 */
export function compareLocalized(
  a: string,
  b: string,
  language: SupportedLanguage
): number {
  return createLocalizedCollator(language).compare(a, b);
}

/**
 * Normalizes text for accent-insensitive and case-insensitive search.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .trim();
}

/**
 * Returns true if the haystack contains every whitespace-separated term
 * from the query, ignoring accents and letter case.
 */
export function matchesSearch(haystack: string, query: string): boolean {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;
  const normalizedHaystack = normalizeSearchText(haystack);
  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  return terms.every((term) => normalizedHaystack.includes(term));
}

/**
 * Extracts a short plain-text excerpt from raw Markdown for library previews.
 */
export function extractMarkdownExcerpt(markdown: string, maxLength = 160): string {
  if (!markdown) return '';
  const cleaned = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength).trimEnd()}…`;
}

/**
 * Counts words in a text string (supports Unicode letters and numbers).
 */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}
