// Author: EuMuno (@eumuno)

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from './AuthContext';
import type { Folder, Tag } from '../types/library';
import {
  createFolder as createFolderService,
  deleteFolder as deleteFolderService,
  listFolders,
  moveFolder as moveFolderService,
  renameFolder as renameFolderService,
} from '../services/folderService';
import {
  createTag as createTagService,
  deleteTag as deleteTagService,
  listTags,
  updateTag as updateTagService,
} from '../services/tagService';
import { logDevError } from '../utils/errorMapper';

interface LibraryContextValue {
  folders: Folder[];
  tags: Tag[];
  loadingMeta: boolean;
  dataVersion: number;
  bumpDataVersion: () => void;
  refreshMeta: () => Promise<void>;
  addFolder: (name: string, parentId?: string | null) => Promise<Folder>;
  renameFolder: (folderId: string, name: string) => Promise<Folder>;
  moveFolder: (folderId: string, newParentId: string | null) => Promise<Folder>;
  removeFolder: (folder: Folder) => Promise<void>;
  addTag: (name: string, color?: string | null) => Promise<Tag>;
  editTag: (
    tagId: string,
    updates: { name?: string; color?: string | null }
  ) => Promise<Tag>;
  removeTag: (tagId: string) => Promise<void>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [folders, setFolders] = useState<Folder[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const refreshMeta = useCallback(async () => {
    if (!userId) {
      setFolders([]);
      setTags([]);
      return;
    }

    setLoadingMeta(true);
    try {
      const [fetchedFolders, fetchedTags] = await Promise.all([
        listFolders(userId),
        listTags(userId),
      ]);
      setFolders(fetchedFolders);
      setTags(fetchedTags);
    } catch (error) {
      logDevError('LibraryContext:refreshMeta', error);
    } finally {
      setLoadingMeta(false);
    }
  }, [userId]);

  useEffect(() => {
    void refreshMeta();
  }, [refreshMeta]);

  const addFolder = useCallback(
    async (name: string, parentId: string | null = null) => {
      if (!user) throw new Error('unauthenticated');
      const created = await createFolderService(user.id, name, parentId);
      setFolders((prev) => [...prev, created]);
      bumpDataVersion();
      return created;
    },
    [user, bumpDataVersion]
  );

  const renameFolder = useCallback(
    async (folderId: string, name: string) => {
      if (!user) throw new Error('unauthenticated');
      const updated = await renameFolderService(user.id, folderId, name);
      setFolders((prev) =>
        prev.map((item) => (item.id === folderId ? updated : item))
      );
      bumpDataVersion();
      return updated;
    },
    [user, bumpDataVersion]
  );

  const moveFolder = useCallback(
    async (folderId: string, newParentId: string | null) => {
      if (!user) throw new Error('unauthenticated');
      const updated = await moveFolderService(user.id, folderId, newParentId, folders);
      setFolders((prev) =>
        prev.map((item) => (item.id === folderId ? updated : item))
      );
      bumpDataVersion();
      return updated;
    },
    [user, folders, bumpDataVersion]
  );

  const removeFolder = useCallback(
    async (folder: Folder) => {
      if (!user) throw new Error('unauthenticated');
      await deleteFolderService(user.id, folder);
      setFolders((prev) =>
        prev
          .filter((item) => item.id !== folder.id)
          .map((item) =>
            item.parent_id === folder.id
              ? { ...item, parent_id: folder.parent_id }
              : item
          )
      );
      bumpDataVersion();
    },
    [user, bumpDataVersion]
  );

  const addTag = useCallback(
    async (name: string, color: string | null = null) => {
      if (!user) throw new Error('unauthenticated');
      const created = await createTagService(user.id, name, color);
      setTags((prev) => [...prev, created]);
      bumpDataVersion();
      return created;
    },
    [user, bumpDataVersion]
  );

  const editTag = useCallback(
    async (tagId: string, updates: { name?: string; color?: string | null }) => {
      if (!user) throw new Error('unauthenticated');
      const updated = await updateTagService(user.id, tagId, updates);
      setTags((prev) => prev.map((item) => (item.id === tagId ? updated : item)));
      bumpDataVersion();
      return updated;
    },
    [user, bumpDataVersion]
  );

  const removeTag = useCallback(
    async (tagId: string) => {
      if (!user) throw new Error('unauthenticated');
      await deleteTagService(user.id, tagId);
      setTags((prev) => prev.filter((item) => item.id !== tagId));
      bumpDataVersion();
    },
    [user, bumpDataVersion]
  );

  const value = useMemo<LibraryContextValue>(
    () => ({
      folders,
      tags,
      loadingMeta,
      dataVersion,
      bumpDataVersion,
      refreshMeta,
      addFolder,
      renameFolder,
      moveFolder,
      removeFolder,
      addTag,
      editTag,
      removeTag,
    }),
    [
      folders,
      tags,
      loadingMeta,
      dataVersion,
      bumpDataVersion,
      refreshMeta,
      addFolder,
      renameFolder,
      moveFolder,
      removeFolder,
      addTag,
      editTag,
      removeTag,
    ]
  );

  return (
    <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
  );
}

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) {
    throw new Error('useLibrary must be used within LibraryProvider');
  }
  return ctx;
}
