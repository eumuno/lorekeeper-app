// Author: EuMuno (@eumuno)

import i18n, { getActiveLanguage } from '../i18n';
import type { SupportedLanguage } from '../i18n/languages';
import { supabase } from '../lib/supabase';
import { AuthServiceError } from '../types/auth';
import type {
  CharacterRecord,
  DocumentRecord,
  Folder,
  Tag,
} from '../types/library';
import { sanitizeFilename } from '../utils/documentExport';
import { logDevError, mapToErrorCode } from '../utils/errorMapper';
import { formatDateTime } from '../utils/formatters';
import { MEDIA_BUCKET } from './storageService';

export type BackupProgressStage =
  | 'fetching'
  | 'documents'
  | 'characters'
  | 'images'
  | 'compressing';

export interface BackupProgress {
  stage: BackupProgressStage;
  completed?: number;
  total?: number;
}

export interface FailedBackupImage {
  characterId: string;
  characterName: string;
  storagePath: string;
}

export interface BackupExportResult {
  fileName: string;
  documentCount: number;
  characterCount: number;
  folderCount: number;
  tagCount: number;
  imageCount: number;
  failedImages: FailedBackupImage[];
  isPartial: boolean;
}

const BACKUP_FORMAT_VERSION = '1.2';
const PAGE_SIZE = 500;
const AVATAR_DOWNLOAD_CONCURRENCY = 4;

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function resolveImageExtension(storagePath: string, mimeType?: string): string {
  const match = storagePath.match(/\.([a-z0-9]+)$/i);
  if (match) {
    const ext = match[1].toLowerCase();
    if (ext === 'jpeg') return 'jpg';
    if (ext === 'jpg' || ext === 'png' || ext === 'webp') return ext;
  }
  if (mimeType && MIME_TO_EXT[mimeType]) {
    return MIME_TO_EXT[mimeType];
  }
  return 'jpg';
}

function requireSupabase() {
  if (!supabase) {
    throw new AuthServiceError('supabase_not_configured');
  }
  return supabase;
}

async function fetchAllPages<T>(
  fetchPage: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const allRows: T[] = [];
  let from = 0;

  while (true) {
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await fetchPage(from, to);
    if (error) {
      throw new AuthServiceError(mapToErrorCode(error, 'backup_export'));
    }
    const page = (data ?? []) as T[];
    allRows.push(...page);
    if (page.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return allRows;
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<void>
): Promise<void> {
  if (items.length === 0) return;
  let nextIndex = 0;
  const workerCount = Math.min(limit, items.length);

  async function runWorker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      await worker(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
}

function buildFolderPathSegments(
  folderId: string | null,
  folderMap: Map<string, Folder>
): string[] {
  if (!folderId) return [];
  const segments: string[] = [];
  const visited = new Set<string>();
  let currentId: string | null = folderId;

  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const folder = folderMap.get(currentId);
    if (!folder) break;
    segments.unshift(sanitizeFilename(folder.name, 'folder'));
    currentId = folder.parent_id;
  }

  return segments;
}

function allocateUniquePath(usedPaths: Set<string>, desiredPath: string): string {
  const lower = desiredPath.toLocaleLowerCase();
  if (!usedPaths.has(lower)) {
    usedPaths.add(lower);
    return desiredPath;
  }

  const dotIndex = desiredPath.lastIndexOf('.');
  const base = dotIndex > 0 ? desiredPath.slice(0, dotIndex) : desiredPath;
  const ext = dotIndex > 0 ? desiredPath.slice(dotIndex) : '';

  let counter = 2;
  while (true) {
    const candidate = `${base} (${counter})${ext}`;
    const candidateLower = candidate.toLocaleLowerCase();
    if (!usedPaths.has(candidateLower)) {
      usedPaths.add(candidateLower);
      return candidate;
    }
    counter += 1;
  }
}

function renderCharacterMarkdown(
  char: CharacterRecord,
  folderPath: string | null,
  tagNames: string[],
  language: SupportedLanguage
): string {
  const t = i18n.getFixedT(language, 'characters');
  const lines: string[] = [];

  const title = char.full_name.trim() || t('unnamed');
  lines.push(`# ${title}`);
  lines.push('');

  const identityPairs: Array<[string, string | null]> = [
    [t('fields.nicknames'), char.nicknames],
    [t('fields.universe'), char.universe],
    [t('fields.pronouns'), char.pronouns],
    [t('fields.age'), char.age],
    [t('fields.birth_date'), char.birth_date],
    [t('fields.species'), char.species],
    [t('fields.nationality'), char.nationality],
    [t('fields.folder'), folderPath],
    [t('fields.tags'), tagNames.length > 0 ? tagNames.join(', ') : null],
  ];

  const filledIdentity = identityPairs.filter(([, val]) => Boolean(val?.trim()));
  if (filledIdentity.length > 0) {
    lines.push(`## ${t('sections.identity')}`);
    lines.push('');
    for (const [label, val] of filledIdentity) {
      lines.push(`- **${label}:** ${val!.trim()}`);
    }
    lines.push('');
  }

  const narrativeFields: Array<[string, string | null]> = [
    [t('fields.appearance'), char.appearance],
    [t('fields.personality'), char.personality],
    [t('fields.backstory'), char.backstory],
    [t('fields.abilities'), char.abilities],
    [t('fields.relationships'), char.relationships],
    [t('fields.family'), char.family],
    [t('fields.likes'), char.likes],
    [t('fields.dislikes'), char.dislikes],
    [t('fields.fears'), char.fears],
    [t('fields.goals'), char.goals],
    [t('fields.trivia'), char.trivia],
    [t('fields.additional_notes'), char.additional_notes],
  ];

  for (const [label, val] of narrativeFields) {
    if (val?.trim()) {
      lines.push(`## ${label}`);
      lines.push('');
      lines.push(val.trim());
      lines.push('');
    }
  }

  const customEntries = Object.entries(char.custom_fields ?? {}).filter(
    ([k, v]) => k.trim() && String(v).trim()
  );
  if (customEntries.length > 0) {
    lines.push(`## ${t('sections.customFields')}`);
    lines.push('');
    for (const [k, v] of customEntries) {
      lines.push(`- **${k.trim()}:** ${String(v).trim()}`);
    }
    lines.push('');
  }

  if (char.markdown_notes?.trim()) {
    lines.push(`## ${t('sections.markdownNotes')}`);
    lines.push('');
    lines.push(char.markdown_notes);
    lines.push('');
  }

  return lines.join('\n').trimEnd() + '\n';
}

function buildBackupReadme(
  username: string,
  exportedAtIso: string,
  language: SupportedLanguage,
  failedImages: FailedBackupImage[]
): string {
  const t = i18n.getFixedT(language, 'export');
  const formattedDate = formatDateTime(exportedAtIso, language);

  const lines = [
    `# ${t('backup.readmeTitle')}`,
    '',
    t('backup.readmeIntro'),
    '',
    `- **${t('backup.readmeExportedAt')}:** ${formattedDate} (${exportedAtIso})`,
    `- **${t('backup.readmeAccount')}:** @${username || 'lorekeeper'}`,
    `- **${t('backup.readmeFormatVersion')}:** ${BACKUP_FORMAT_VERSION}`,
    '',
    `## ${t('backup.readmeScopeTitle')}`,
    '',
    t('backup.readmeScopeNote'),
    '',
    `## ${t('backup.readmeStructureTitle')}`,
    '',
    `- \`${t('backup.readmeStructureDocs')}\``,
    `- \`${t('backup.readmeStructureCharsJson')}\``,
    `- \`${t('backup.readmeStructureCharsMd')}\``,
    `- \`${t('backup.readmeStructureCharsImages')}\``,
    `- \`${t('backup.readmeStructureMetadata')}\``,
    '',
  ];

  if (failedImages.length > 0) {
    lines.push(`## ${t('backup.readmePartialTitle')}`);
    lines.push('');
    lines.push(
      t('backup.readmePartialIntro', { count: failedImages.length })
    );
    lines.push('');
    for (const item of failedImages) {
      lines.push(`- ${item.characterName} (\`${item.storagePath}\`)`);
    }
    lines.push('');
  }

  lines.push(`> ${t('backup.readmePrivacyNote')}`);
  lines.push('');

  return lines.join('\n');
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
}

export async function exportFullLibraryBackup(
  userId: string,
  username: string,
  onProgress?: (progress: BackupProgress) => void
): Promise<BackupExportResult> {
  const client = requireSupabase();
  const activeLanguage = getActiveLanguage();
  const exportedAtIso = new Date().toISOString();

  onProgress?.({ stage: 'fetching' });

  const [
    folders,
    tags,
    documents,
    documentTags,
    characters,
    characterTags,
  ] = await Promise.all([
    fetchAllPages<Folder>((from, to) =>
      client
        .from('folders')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('sort_order', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
    ),
    fetchAllPages<Tag>((from, to) =>
      client
        .from('tags')
        .select('*')
        .eq('user_id', userId)
        .order('name', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
    ),
    fetchAllPages<DocumentRecord>((from, to) =>
      client
        .from('documents')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to)
    ),
    fetchAllPages<{ document_id: string; tag_id: string }>((from, to) =>
      client
        .from('document_tags')
        .select('document_id, tag_id')
        .eq('user_id', userId)
        .order('document_id', { ascending: true })
        .order('tag_id', { ascending: true })
        .range(from, to)
    ),
    fetchAllPages<CharacterRecord>((from, to) =>
      client
        .from('characters')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to)
    ),
    fetchAllPages<{ character_id: string; tag_id: string }>((from, to) =>
      client
        .from('character_tags')
        .select('character_id, tag_id')
        .eq('user_id', userId)
        .order('character_id', { ascending: true })
        .order('tag_id', { ascending: true })
        .range(from, to)
    ),
  ]);

  const folderMap = new Map(folders.map((folder) => [folder.id, folder]));
  const tagMap = new Map(tags.map((tag) => [tag.id, tag]));

  const docTagMap = new Map<string, string[]>();
  for (const row of documentTags) {
    const list = docTagMap.get(row.document_id) ?? [];
    list.push(row.tag_id);
    docTagMap.set(row.document_id, list);
  }

  const charTagMap = new Map<string, string[]>();
  for (const row of characterTags) {
    const list = charTagMap.get(row.character_id) ?? [];
    list.push(row.tag_id);
    charTagMap.set(row.character_id, list);
  }

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const usedPaths = new Set<string>();

  // 1. Package documents (.md preserving raw Markdown & inline HTML)
  onProgress?.({ stage: 'documents' });
  const documentMetadata = documents.map((doc) => {
    const folderSegments = buildFolderPathSegments(doc.folder_id, folderMap);
    const baseName = sanitizeFilename(doc.title, 'untitled-document');
    const fileName = baseName.toLowerCase().endsWith('.md')
      ? baseName
      : `${baseName}.md`;
    const desiredPath = ['documents', ...folderSegments, fileName].join('/');
    const archivePath = allocateUniquePath(usedPaths, desiredPath);

    zip.file(archivePath, doc.content ?? '');

    return {
      id: doc.id,
      title: doc.title,
      folderId: doc.folder_id,
      tagIds: docTagMap.get(doc.id) ?? [],
      isFavorite: doc.is_favorite,
      lastOpenedAt: doc.last_opened_at,
      createdAt: doc.created_at,
      updatedAt: doc.updated_at,
      archivePath,
    };
  });

  // 2. Download private character reference images with bounded concurrency
  const preparedCharacters = characters.map((char) => {
    const baseName = sanitizeFilename(char.full_name, 'unnamed-character');
    const jsonPath = allocateUniquePath(
      usedPaths,
      `characters/json/${baseName}.json`
    );
    const markdownPath = allocateUniquePath(
      usedPaths,
      `characters/markdown/${baseName}.md`
    );
    return { char, baseName, jsonPath, markdownPath };
  });

  const charactersWithImages = preparedCharacters.filter((entry) =>
    Boolean(entry.char.avatar_path)
  );
  const downloadedImagePaths = new Map<string, string>();
  const failedImages: FailedBackupImage[] = [];
  let imageCount = 0;

  if (charactersWithImages.length > 0) {
    let completedDownloads = 0;
    onProgress?.({
      stage: 'images',
      completed: 0,
      total: charactersWithImages.length,
    });

    await runWithConcurrency(
      charactersWithImages,
      AVATAR_DOWNLOAD_CONCURRENCY,
      async ({ char, baseName }) => {
        const storagePath = char.avatar_path!;
        try {
          const { data: blob, error: downloadError } = await client.storage
            .from(MEDIA_BUCKET)
            .download(storagePath);

          if (downloadError || !blob) {
            logDevError('backup:downloadCharacterImage', downloadError);
            failedImages.push({
              characterId: char.id,
              characterName: char.full_name.trim() || 'unnamed-character',
              storagePath,
            });
          } else {
            const ext = resolveImageExtension(storagePath, blob.type);
            const allocatedImagePath = allocateUniquePath(
              usedPaths,
              `characters/images/${baseName}.${ext}`
            );
            zip.file(allocatedImagePath, blob);
            downloadedImagePaths.set(char.id, allocatedImagePath);
            imageCount += 1;
          }
        } catch (downloadErr) {
          logDevError('backup:downloadCharacterImage', downloadErr);
          failedImages.push({
            characterId: char.id,
            characterName: char.full_name.trim() || 'unnamed-character',
            storagePath,
          });
        } finally {
          completedDownloads += 1;
          onProgress?.({
            stage: 'images',
            completed: completedDownloads,
            total: charactersWithImages.length,
          });
        }
      }
    );
  }

  // 3. Package character sheets (JSON + readable Markdown)
  onProgress?.({ stage: 'characters' });
  const characterMetadata = preparedCharacters.map(
    ({ char, jsonPath, markdownPath }) => {
      const imagePath = downloadedImagePaths.get(char.id) ?? null;
      const tagIds = charTagMap.get(char.id) ?? [];
      const tagNames = tagIds
        .map((id) => tagMap.get(id)?.name)
        .filter((name): name is string => Boolean(name));
      const folderSegments = buildFolderPathSegments(char.folder_id, folderMap);
      const folderPath =
        folderSegments.length > 0 ? folderSegments.join(' / ') : null;

      const structuredChar = {
        id: char.id,
        folderId: char.folder_id,
        tagIds,
        fullName: char.full_name,
        nicknames: char.nicknames,
        age: char.age,
        birthDate: char.birth_date,
        pronouns: char.pronouns,
        nationality: char.nationality,
        species: char.species,
        universe: char.universe,
        appearance: char.appearance,
        personality: char.personality,
        backstory: char.backstory,
        abilities: char.abilities,
        relationships: char.relationships,
        family: char.family,
        likes: char.likes,
        dislikes: char.dislikes,
        fears: char.fears,
        goals: char.goals,
        trivia: char.trivia,
        additionalNotes: char.additional_notes,
        markdownNotes: char.markdown_notes ?? '',
        customFields: char.custom_fields ?? {},
        avatarPath: char.avatar_path,
        imagePath,
        isFavorite: char.is_favorite,
        createdAt: char.created_at,
        updatedAt: char.updated_at,
      };

      zip.file(jsonPath, JSON.stringify(structuredChar, null, 2));
      zip.file(
        markdownPath,
        renderCharacterMarkdown(char, folderPath, tagNames, activeLanguage)
      );

      return {
        id: char.id,
        fullName: char.full_name,
        folderId: char.folder_id,
        tagIds,
        universe: char.universe,
        isFavorite: char.is_favorite,
        avatarPath: char.avatar_path,
        imagePath,
        createdAt: char.created_at,
        updatedAt: char.updated_at,
        jsonPath,
        markdownPath,
      };
    }
  );

  // 4. Language-independent metadata.json
  const isPartial = failedImages.length > 0;
  const warnings = isPartial
    ? [
        `${failedImages.length} character image(s) could not be downloaded and were omitted from this archive.`,
      ]
    : [];

  const metadata = {
    application: 'Lorekeeper',
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: exportedAtIso,
    status: isPartial ? 'partial' : 'complete',
    account: {
      username,
    },
    counts: {
      folders: folders.length,
      tags: tags.length,
      documents: documents.length,
      characters: characters.length,
      characterImages: imageCount,
      failedCharacterImages: failedImages.length,
    },
    warnings,
    failedImages,
    folders: folders.map((f) => ({
      id: f.id,
      parentId: f.parent_id,
      name: f.name,
      sortOrder: f.sort_order,
      createdAt: f.created_at,
      updatedAt: f.updated_at,
    })),
    tags: tags.map((t) => ({
      id: t.id,
      name: t.name,
      color: t.color,
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    })),
    documents: documentMetadata,
    characters: characterMetadata,
    documentTags: documentTags.map((row) => ({
      documentId: row.document_id,
      tagId: row.tag_id,
    })),
    characterTags: characterTags.map((row) => ({
      characterId: row.character_id,
      tagId: row.tag_id,
    })),
  };

  zip.file('metadata.json', JSON.stringify(metadata, null, 2));

  // 5. README.md in the active UI language
  zip.file(
    'README.md',
    buildBackupReadme(username, exportedAtIso, activeLanguage, failedImages)
  );

  // 6. Generate and trigger download
  onProgress?.({ stage: 'compressing' });
  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const dateStamp = exportedAtIso.slice(0, 10);
  const safeUser = sanitizeFilename(username || 'library', 'library');
  const fileName = `lorekeeper-backup-${safeUser}-${dateStamp}.zip`;
  triggerBlobDownload(blob, fileName);

  return {
    fileName,
    documentCount: documents.length,
    characterCount: characters.length,
    folderCount: folders.length,
    tagCount: tags.length,
    imageCount,
    failedImages,
    isPartial,
  };
}
