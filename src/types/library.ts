// Author: EuMuno (@eumuno)

export interface Folder {
  id: string;
  user_id: string;
  parent_id: string | null;
  name: string;
  sort_order: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FolderTreeNode extends Folder {
  children: FolderTreeNode[];
  depth: number;
}

export interface Tag {
  id: string;
  user_id: string;
  name: string;
  color: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentRecord {
  id: string;
  user_id: string;
  folder_id: string | null;
  title: string;
  content: string;
  is_favorite: boolean;
  deleted_at: string | null;
  last_opened_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentWithTags extends DocumentRecord {
  tag_ids: string[];
}

export interface DocumentVersion {
  id: string;
  document_id: string;
  user_id: string;
  title: string;
  content: string;
  created_at: string;
}

export interface CharacterSummary {
  id: string;
  user_id: string;
  folder_id: string | null;
  full_name: string;
  nicknames: string | null;
  universe: string | null;
  avatar_path: string | null;
  is_favorite: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CharacterRecord {
  id: string;
  user_id: string;
  folder_id: string | null;
  full_name: string;
  nicknames: string | null;
  age: string | null;
  birth_date: string | null;
  pronouns: string | null;
  nationality: string | null;
  species: string | null;
  universe: string | null;
  appearance: string | null;
  personality: string | null;
  backstory: string | null;
  abilities: string | null;
  relationships: string | null;
  family: string | null;
  likes: string | null;
  dislikes: string | null;
  fears: string | null;
  goals: string | null;
  trivia: string | null;
  additional_notes: string | null;
  markdown_notes: string;
  custom_fields: Record<string, string>;
  avatar_path: string | null;
  is_favorite: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CharacterWithTags extends CharacterRecord {
  tag_ids: string[];
}

export type CharacterSortField = 'updated_at' | 'created_at' | 'full_name' | 'universe';
export type DocumentSortField = 'updated_at' | 'created_at' | 'title';
export type SortDirection = 'asc' | 'desc';
export type DocumentViewMode = 'grid' | 'list';
export type LibraryFilter = 'all' | 'favorites' | 'trash';

export interface DashboardCounts {
  documents: number;
  characters: number;
  folders: number;
  favorites: number;
}

export interface DashboardSummary {
  counts: DashboardCounts;
  continueEditing: DocumentRecord[];
  recentDocuments: DocumentRecord[];
  recentCharacters: CharacterSummary[];
  favoriteDocuments: DocumentRecord[];
  favoriteCharacters: CharacterSummary[];
}

export const TAG_COLOR_SWATCHES = [
  '#D9463E',
  '#EA580C',
  '#D97706',
  '#65A30D',
  '#16A34A',
  '#0D9488',
  '#0284C7',
  '#2563EB',
  '#7C3AED',
  '#C026D3',
  '#E11D48',
  '#64748B',
] as const;
