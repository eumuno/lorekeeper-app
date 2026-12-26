// Author: EuMuno (@eumuno)

export interface LocalDocumentDraft {
  documentId: string;
  title: string;
  content: string;
  folderId: string | null;
  savedAt: string;
}

const DRAFT_PREFIX = 'lorekeeper_draft_v1';

function getDraftKey(userId: string, documentId: string): string {
  return `${DRAFT_PREFIX}:${userId}:${documentId}`;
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
