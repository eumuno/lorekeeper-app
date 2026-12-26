// Author: EuMuno (@eumuno)

import { supabase } from '../lib/supabase';
import { AuthServiceError } from '../types/auth';
import type { DocumentVersion } from '../types/library';
import { mapToErrorCode } from '../utils/errorMapper';

const MAX_VERSIONS_PER_DOCUMENT = 25;

function requireSupabase() {
  if (!supabase) {
    throw new AuthServiceError('supabase_not_configured');
  }
  return supabase;
}

export async function listDocumentVersions(
  userId: string,
  documentId: string
): Promise<DocumentVersion[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('document_versions')
    .select('*')
    .eq('user_id', userId)
    .eq('document_id', documentId)
    .order('created_at', { ascending: false })
    .limit(MAX_VERSIONS_PER_DOCUMENT);

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'document_load'));
  }

  return (data ?? []) as DocumentVersion[];
}

/**
 * Saves a version snapshot for a document if the content/title actually changed
 * compared to the most recent stored snapshot, and prunes older snapshots beyond
 * MAX_VERSIONS_PER_DOCUMENT to keep database usage lean.
 */
export async function saveDocumentVersionSnapshot(
  userId: string,
  documentId: string,
  title: string,
  content: string
): Promise<DocumentVersion | null> {
  const client = requireSupabase();

  const { data: latestRows, error: latestError } = await client
    .from('document_versions')
    .select('id, title, content')
    .eq('user_id', userId)
    .eq('document_id', documentId)
    .order('created_at', { ascending: false })
    .limit(1);

  if (latestError) {
    throw new AuthServiceError(mapToErrorCode(latestError, 'document_save'));
  }

  const latest = (latestRows?.[0] ?? null) as
    | { id: string; title: string; content: string }
    | null;

  if (latest && latest.title === title && latest.content === content) {
    return null;
  }

  const { data: inserted, error: insertError } = await client
    .from('document_versions')
    .insert({
      user_id: userId,
      document_id: documentId,
      title,
      content,
    })
    .select('*')
    .single();

  if (insertError) {
    throw new AuthServiceError(mapToErrorCode(insertError, 'document_save'));
  }

  // Prune older snapshots beyond MAX_VERSIONS_PER_DOCUMENT (best-effort)
  const { data: overflowRows } = await client
    .from('document_versions')
    .select('id')
    .eq('user_id', userId)
    .eq('document_id', documentId)
    .order('created_at', { ascending: false })
    .range(MAX_VERSIONS_PER_DOCUMENT, MAX_VERSIONS_PER_DOCUMENT + 50);

  const idsToDelete = ((overflowRows ?? []) as Array<{ id: string }>).map(
    (row) => row.id
  );
  if (idsToDelete.length > 0) {
    await client
      .from('document_versions')
      .delete()
      .eq('user_id', userId)
      .in('id', idsToDelete);
  }

  return inserted as DocumentVersion;
}
