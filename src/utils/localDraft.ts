// Author: EuMuno (@eumuno)

export interface LocalDocumentDraft {
  documentId: string;
  title: string;
  content: string;
  folderId: string | null;
  savedAt: string;
}

const DRAFT_PREFIX = 'lorekeeper_draft_v1';
const CHARACTER_DRAFT_PREFIX = 'lorekeeper_character_draft_v1';

function getDraftKey(userId: string, documentId: string): string {
  return `${DRAFT_PREFIX}:${userId}:${documentId}`;
}

function getUserDraftKeys(userId: string): string[] {
  const keys: string[] = [];
  const docPrefix = `${DRAFT_PREFIX}:${userId}:`;
  const charPrefix = `${CHARACTER_DRAFT_PREFIX}:${userId}:`;

  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && (key.startsWith(docPrefix) || key.startsWith(charPrefix))) {
        keys.push(key);
      }
    }
  } catch {
    // Ignore storage errors
  }

  return keys;
}

/**
 * Returns how many local drafts (documents and character sheets) are saved
 * in localStorage for the given user.
 */
export function countUserLocalDrafts(userId: string): number {
  return getUserDraftKeys(userId).length;
}

/**
 * Removes all local drafts (documents and character sheets) saved in
 * localStorage for the given user.
 */
export function clearAllUserLocalDrafts(userId: string): void {
  const keys = getUserDraftKeys(userId);
  try {
    for (const key of keys) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

export function saveLocalDraft(
  userId: string,
  draft: Omit<LocalDocumentDraft, 'savedAt'>
): void {
  try {
    const payload: LocalDocumentDraft = {
      ...draft,
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(
      getDraftKey(userId, draft.documentId),
      JSON.stringify(payload)
    );
  } catch {
    // Ignore quota or private-browsing storage errors
  }
}

export function readLocalDraft(
  userId: string,
  documentId: string
): LocalDocumentDraft | null {
  try {
    const raw = window.localStorage.getItem(getDraftKey(userId, documentId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalDocumentDraft>;
    if (
      parsed.documentId !== documentId ||
      typeof parsed.title !== 'string' ||
      typeof parsed.content !== 'string' ||
      typeof parsed.savedAt !== 'string'
    ) {
      return null;
    }
    return {
      documentId: parsed.documentId,
      title: parsed.title,
      content: parsed.content,
      folderId: typeof parsed.folderId === 'string' ? parsed.folderId : null,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

export function clearLocalDraft(userId: string, documentId: string): void {
  try {
    window.localStorage.removeItem(getDraftKey(userId, documentId));
  } catch {
    // Ignore storage errors
  }
}
