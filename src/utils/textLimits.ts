// Titles allow a subtitle, names allow several words, and tags stay short
// enough to scan as filters. Match native input maxLength (UTF-16 units).
export const DOCUMENT_TITLE_MAX_LENGTH = 120;
export const NAME_MAX_LENGTH = 80;
export const TAG_NAME_MAX_LENGTH = 40;

function fitLabel(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return value.slice(0, maxLength).replace(/[\uD800-\uDBFF]$/u, '');
}

export function shortenGeneratedLabel(value: string, maxLength: number): string {
  return fitLabel(value, maxLength).trimEnd();
}

export function limitLabelInput(value: string, previous: string, maxLength: number): string {
  // An existing overlong label can be edited or shortened without losing its text.
  return fitLabel(value, Math.max(maxLength, previous.length));
}
