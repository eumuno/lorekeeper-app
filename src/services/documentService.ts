// Author: EuMuno (@eumuno)

import { supabase } from '../lib/supabase';
import { AuthServiceError } from '../types/auth';
import type { DocumentRecord, DocumentWithTags } from '../types/library';
import { mapToErrorCode } from '../utils/errorMapper';
import { DOCUMENT_TITLE_MAX_LENGTH, shortenGeneratedLabel } from '../utils/textLimits';

function requireSupabase() {
  if (!supabase) {
    throw new AuthServiceError('supabase_not_configured');
  }
  return supabase;
}

interface RawDocumentRow extends DocumentRecord {
  document_tags?: Array<{ tag_id: string }> | null;
}

function hydrateDocument(row: RawDocumentRow): DocumentWithTags {
  const { document_tags, ...doc } = row;
  return {
    ...doc,
    tag_ids: (document_tags ?? []).map((entry) => entry.tag_id),
  };
}

export async function listDocuments(userId: string): Promise<DocumentWithTags[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('documents')
    .select('*, document_tags(tag_id)')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'document_load'));
  }

  return ((data ?? []) as RawDocumentRow[]).map(hydrateDocument);
}

export async function getDocumentById(
  userId: string,
  documentId: string
): Promise<DocumentWithTags> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('documents')
    .select('*, document_tags(tag_id)')
    .eq('id', documentId)
    .eq('user_id', userId)
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'document_load'));
  }

  return hydrateDocument(data as RawDocumentRow);
}

export interface CreateDocumentInput {
  title?: string;
  content?: string;
  folderId?: string | null;
  tagIds?: string[];
}

export async function createDocument(
  userId: string,
  input: CreateDocumentInput = {}
): Promise<DocumentWithTags> {
  const client = requireSupabase();
  const now = new Date().toISOString();

  const { data, error } = await client
    .from('documents')
    .insert({
      user_id: userId,
      title: input.title ?? '',
      content: input.content ?? '',
      folder_id: input.folderId ?? null,
      last_opened_at: now,
    })
    .select('*')
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'document_save'));
  }

  const created = data as DocumentRecord;
  const tagIds = Array.from(new Set(input.tagIds ?? []));

  if (tagIds.length > 0) {
    const { error: tagError } = await client.from('document_tags').insert(
      tagIds.map((tagId) => ({
        user_id: userId,
        document_id: created.id,
        tag_id: tagId,
      }))
    );

    if (tagError) {
      throw new AuthServiceError(mapToErrorCode(tagError, 'tag_save'));
    }
  }

  return {
    ...created,
    tag_ids: tagIds,
  };
}

export interface UpdateDocumentInput {
  title?: string;
  content?: string;
  folder_id?: string | null;
  is_favorite?: boolean;
  last_opened_at?: string | null;
}

export async function updateDocument(
  userId: string,
  documentId: string,
  updates: UpdateDocumentInput
): Promise<DocumentRecord> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('documents')
    .update(updates)
    .eq('id', documentId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'document_save'));
  }

  return data as DocumentRecord;
}

export async function touchDocumentOpened(
  userId: string,
  documentId: string
): Promise<void> {
  const client = requireSupabase();
  await client
    .from('documents')
    .update({ last_opened_at: new Date().toISOString() })
    .eq('id', documentId)
    .eq('user_id', userId);
}

export interface DuplicateTitleFormatters {
  firstCopy: (baseTitle: string) => string;
  numberedCopy: (baseTitle: string, count: number) => string;
}

const COPY_SUFFIX_PATTERN = /\s*\((?:Copy|Cópia)(?:\s+\d+)?\)$/i;

export function buildUniqueCopyTitle(
  rawBaseTitle: string,
  existingTitles: Iterable<string>,
  formatters: DuplicateTitleFormatters
): string {
  const normalizedExisting = new Set<string>();
  for (const title of existingTitles) {
    normalizedExisting.add(title.trim().toLowerCase());
  }

  const trimmed = rawBaseTitle.trim();
  const stripped = trimmed.replace(COPY_SUFFIX_PATTERN, '').trim();
  const baseTitle = stripped || trimmed;

  function formatCandidate(format: (title: string) => string) {
    const suffixLength = format('').length;
    return format(shortenGeneratedLabel(baseTitle, DOCUMENT_TITLE_MAX_LENGTH - suffixLength)).trim();
  }

  const firstCandidate = formatCandidate(formatters.firstCopy);
  if (!normalizedExisting.has(firstCandidate.trim().toLowerCase())) {
    return firstCandidate;
  }

  let counter = 2;
  while (counter < 10_000) {
    const candidate = formatCandidate((title) => formatters.numberedCopy(title, counter));
    if (!normalizedExisting.has(candidate.trim().toLowerCase())) {
      return candidate;
    }
    counter += 1;
  }

  return formatCandidate((title) => formatters.numberedCopy(title, Date.now()));
}

export async function duplicateDocument(
  userId: string,
  source: DocumentWithTags,
  baseTitle: string,
  formatters: DuplicateTitleFormatters
): Promise<DocumentWithTags> {
  const client = requireSupabase();
  const { data: existingRows, error: listError } = await client
    .from('documents')
    .select('title')
    .eq('user_id', userId)
    .is('deleted_at', null);

  if (listError) {
    throw new AuthServiceError(mapToErrorCode(listError, 'document_save'));
  }

  const existingTitles = ((existingRows ?? []) as Array<{ title: string }>).map(
    (row) => row.title
  );
  const copyTitle = buildUniqueCopyTitle(baseTitle, existingTitles, formatters);

  return createDocument(userId, {
    title: copyTitle,
    content: source.content,
    folderId: source.folder_id,
    tagIds: source.tag_ids,
  });
}

export async function toggleDocumentFavorite(
  userId: string,
  documentId: string,
  isFavorite: boolean
): Promise<DocumentRecord> {
  return updateDocument(userId, documentId, { is_favorite: isFavorite });
}

export async function moveDocumentToFolder(
  userId: string,
  documentId: string,
  folderId: string | null
): Promise<DocumentRecord> {
  return updateDocument(userId, documentId, { folder_id: folderId });
}

export async function softDeleteDocument(
  userId: string,
  documentId: string
): Promise<DocumentRecord> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('documents')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', documentId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'document_delete'));
  }

  return data as DocumentRecord;
}

export async function restoreDocument(
  userId: string,
  documentId: string
): Promise<DocumentRecord> {
  const client = requireSupabase();

  const { data: currentDoc, error: fetchError } = await client
    .from('documents')
    .select('folder_id')
    .eq('id', documentId)
    .eq('user_id', userId)
    .single();

  if (fetchError) {
    throw new AuthServiceError(mapToErrorCode(fetchError, 'document_save'));
  }

  let targetFolderId = (currentDoc as { folder_id: string | null }).folder_id;

  if (targetFolderId) {
    const { data: existingFolder } = await client
      .from('folders')
      .select('id')
      .eq('id', targetFolderId)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .maybeSingle();

    if (!existingFolder) {
      targetFolderId = null;
    }
  }

  const { data, error } = await client
    .from('documents')
    .update({ deleted_at: null, folder_id: targetFolderId })
    .eq('id', documentId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'document_save'));
  }

  return data as DocumentRecord;
}

export async function permanentlyDeleteDocument(
  userId: string,
  documentId: string
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('documents')
    .delete()
    .eq('id', documentId)
    .eq('user_id', userId);

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'document_delete'));
  }
}

export async function emptyTrash(userId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('documents')
    .delete()
    .eq('user_id', userId)
    .not('deleted_at', 'is', null);

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'document_delete'));
  }
}
