// Author: EuMuno (@eumuno)

import { supabase } from '../lib/supabase';
import type { SupportedLanguage } from '../i18n/languages';
import { AuthServiceError } from '../types/auth';
import type { Folder, FolderTreeNode } from '../types/library';
import { mapToErrorCode } from '../utils/errorMapper';
import { compareLocalized } from '../utils/formatters';

function requireSupabase() {
  if (!supabase) {
    throw new AuthServiceError('supabase_not_configured');
  }
  return supabase;
}

export async function listFolders(userId: string): Promise<Folder[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('folders')
    .select('*')
    .eq('user_id', userId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'general'));
  }

  return (data ?? []) as Folder[];
}

export async function createFolder(
  userId: string,
  name: string,
  parentId: string | null = null
): Promise<Folder> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new AuthServiceError('folder_name_required');
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('folders')
    .insert({
      user_id: userId,
      name: trimmed,
      parent_id: parentId,
    })
    .select('*')
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'folder_save'));
  }

  return data as Folder;
}

export async function renameFolder(
  userId: string,
  folderId: string,
  name: string
): Promise<Folder> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new AuthServiceError('folder_name_required');
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('folders')
    .update({ name: trimmed })
    .eq('id', folderId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'folder_save'));
  }

  return data as Folder;
}

export async function moveFolder(
  userId: string,
  folderId: string,
  newParentId: string | null,
  allFolders: Folder[]
): Promise<Folder> {
  if (newParentId === folderId) {
    throw new AuthServiceError('folder_cycle_detected');
  }

  if (newParentId) {
    const descendants = getDescendantFolderIds(allFolders, folderId);
    if (descendants.has(newParentId)) {
      throw new AuthServiceError('folder_cycle_detected');
    }
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('folders')
    .update({ parent_id: newParentId })
    .eq('id', folderId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'folder_save'));
  }

  return data as Folder;
}

export interface FolderDeleteImpact {
  subfolders: number;
  documents: number;
  characters: number;
}

/**
 * Counts direct subfolders, active documents, and active character sheets
 * currently inside a folder so the confirmation dialog can show exact impact.
 */
export async function getFolderDeleteImpact(
  userId: string,
  folderId: string
): Promise<FolderDeleteImpact> {
  const client = requireSupabase();

  const [subfoldersRes, documentsRes, charactersRes] = await Promise.all([
    client
      .from('folders')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('parent_id', folderId)
      .is('deleted_at', null),
    client
      .from('documents')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('folder_id', folderId)
      .is('deleted_at', null),
    client
      .from('characters')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('folder_id', folderId)
      .is('deleted_at', null),
  ]);

  if (subfoldersRes.error) {
    throw new AuthServiceError(mapToErrorCode(subfoldersRes.error, 'general'));
  }
  if (documentsRes.error) {
    throw new AuthServiceError(mapToErrorCode(documentsRes.error, 'general'));
  }
  if (charactersRes.error) {
    throw new AuthServiceError(mapToErrorCode(charactersRes.error, 'general'));
  }

  return {
    subfolders: subfoldersRes.count ?? 0,
    documents: documentsRes.count ?? 0,
    characters: charactersRes.count ?? 0,
  };
}

/**
 * Deletes a folder atomically inside a single database transaction:
 * 1. Promotes direct child folders to the deleted folder's parent.
 * 2. Unlinks documents and character sheets in this folder (sets folder_id = null).
 * 3. Permanently removes the folder row.
 */
export async function deleteFolder(
  _userId: string,
  folder: Folder
): Promise<void> {
  const client = requireSupabase();

  const { data, error } = await client.rpc('delete_folder_atomic', {
    p_folder_id: folder.id,
  });

  if (error || data !== true) {
    throw new AuthServiceError(
      mapToErrorCode(error ?? { code: 'folder_delete_failed' }, 'folder_delete')
    );
  }
}

/**
 * Builds a recursive folder tree sorted alphabetically according to the active locale.
 */
export function buildFolderTree(
  folders: Folder[],
  language: SupportedLanguage
): FolderTreeNode[] {
  const map = new Map<string, FolderTreeNode>();
  for (const folder of folders) {
    map.set(folder.id, { ...folder, children: [], depth: 0 });
  }

  const roots: FolderTreeNode[] = [];
  for (const node of map.values()) {
    if (node.parent_id && map.has(node.parent_id)) {
      map.get(node.parent_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  function sortAndAssignDepth(nodes: FolderTreeNode[], depth: number): void {
    nodes.sort((a, b) => compareLocalized(a.name, b.name, language));
    for (const node of nodes) {
      node.depth = depth;
      sortAndAssignDepth(node.children, depth + 1);
    }
  }

  sortAndAssignDepth(roots, 0);
  return roots;
}

/**
 * Flattens a folder tree in depth-first order for `<select>` dropdowns.
 */
export function flattenFolderTree(nodes: FolderTreeNode[]): FolderTreeNode[] {
  const result: FolderTreeNode[] = [];
  function walk(list: FolderTreeNode[]) {
    for (const node of list) {
      result.push(node);
      walk(node.children);
    }
  }
  walk(nodes);
  return result;
}

/**
 * Returns a Set of all descendant folder IDs for cycle prevention or subtree filtering.
 */
export function getDescendantFolderIds(
  folders: Folder[],
  folderId: string
): Set<string> {
  const byParent = new Map<string, string[]>();
  for (const f of folders) {
    if (!f.parent_id) continue;
    const list = byParent.get(f.parent_id) ?? [];
    list.push(f.id);
    byParent.set(f.parent_id, list);
  }

  const visited = new Set<string>();
  const stack = [...(byParent.get(folderId) ?? [])];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (visited.has(current)) continue;
    visited.add(current);
    const children = byParent.get(current);
    if (children) stack.push(...children);
  }
  return visited;
}

/**
 * Returns the ordered breadcrumb trail from root down to the given folderId.
 */
export function getFolderBreadcrumb(
  folders: Folder[],
  folderId: string | null
): Folder[] {
  if (!folderId) return [];
  const byId = new Map(folders.map((f) => [f.id, f]));
  const trail: Folder[] = [];
  const seen = new Set<string>();

  let current = byId.get(folderId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    trail.unshift(current);
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }

  return trail;
}
