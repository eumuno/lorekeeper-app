// Author: EuMuno (@eumuno)

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownAZ,
  ArrowUpAZ,
  Copy,
  Folder as FolderIcon,
  LayoutGrid,
  List as ListIcon,
  Pencil,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CharacterAvatar } from '../components/characters/CharacterAvatar';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { LibrarySkeleton } from '../components/library/LibrarySkeleton';
import { useAuth } from '../contexts/AuthContext';
import { useLibrary } from '../contexts/LibraryContext';
import { useToast } from '../contexts/ToastContext';
import { getActiveLanguage } from '../i18n';
import {
  deleteCharacter,
  duplicateCharacter,
  listCharacters,
  toggleCharacterFavorite,
} from '../services/characterService';
import { buildFolderTree, flattenFolderTree } from '../services/folderService';
import {
  TAG_COLOR_SWATCHES,
  type CharacterSortField,
  type CharacterWithTags,
  type DocumentViewMode,
  type SortDirection,
} from '../types/library';
import { mapToErrorCode } from '../utils/errorMapper';
import {
  compareLocalized,
  formatDateTime,
  formatRelativeTime,
  matchesSearch,
} from '../utils/formatters';

const VIEW_MODE_STORAGE_KEY = 'lorekeeper_characters_view_mode';

export function CharactersPage() {
  const { t } = useTranslation(['characters', 'common', 'errors']);
  const { user } = useAuth();
  const { folders, tags, dataVersion, bumpDataVersion } = useLibrary();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeLanguage = getActiveLanguage();

  const [characters, setCharacters] = useState<CharacterWithTags[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') ?? '');
  const [selectedFolderId, setSelectedFolderId] = useState(
    searchParams.get('folder') ?? ''
  );
  const [selectedTagId, setSelectedTagId] = useState(searchParams.get('tag') ?? '');
  const [selectedUniverse, setSelectedUniverse] = useState(
    searchParams.get('universe') ?? ''
  );
  const [favoritesOnly, setFavoritesOnly] = useState(
    searchParams.get('favorites') === 'true'
  );
  const [sortField, setSortField] = useState<CharacterSortField>('updated_at');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [viewMode, setViewMode] = useState<DocumentViewMode>(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      return saved === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const [deletingTarget, setDeletingTarget] = useState<CharacterWithTags | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const userId = user?.id ?? null;
  const hasLoadedRef = useRef(false);
  const fetchSeqRef = useRef(0);

  const loadCharacters = useCallback(async () => {
    if (!userId) return;
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setErrorCode(null);
    try {
      const rows = await listCharacters(userId);
      if (seq !== fetchSeqRef.current) return;
      setCharacters(rows);
      hasLoadedRef.current = true;
    } catch (error) {
      if (seq !== fetchSeqRef.current) return;
      setErrorCode(mapToErrorCode(error, 'character_load'));
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }, [userId]);

  useEffect(() => {
    void loadCharacters();
  }, [loadCharacters, dataVersion]);

  const folderOptions = useMemo(
    () => flattenFolderTree(buildFolderTree(folders, activeLanguage)),
    [folders, activeLanguage]
  );

  const folderMap = useMemo(
    () => new Map(folders.map((folder) => [folder.id, folder])),
    [folders]
  );

  const tagMap = useMemo(
    () => new Map(tags.map((tag) => [tag.id, tag])),
    [tags]
  );

  const sortedTags = useMemo(
    () =>
      [...tags].sort((a, b) => compareLocalized(a.name, b.name, activeLanguage)),
    [tags, activeLanguage]
  );

  const universeOptions = useMemo(() => {
    const set = new Set<string>();
    for (const char of characters) {
      const u = char.universe?.trim();
      if (u) set.add(u);
    }
    return Array.from(set).sort((a, b) => compareLocalized(a, b, activeLanguage));
  }, [characters, activeLanguage]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      selectedFolderId ||
      selectedTagId ||
      selectedUniverse ||
      favoritesOnly
  );

  const filteredCharacters = useMemo(() => {
    const filtered = characters.filter((char) => {
      if (favoritesOnly && !char.is_favorite) return false;
      if (selectedFolderId && char.folder_id !== selectedFolderId) return false;
      if (selectedTagId && !char.tag_ids.includes(selectedTagId)) return false;
      if (
        selectedUniverse &&
        (char.universe?.trim() ?? '') !== selectedUniverse
      ) {
        return false;
      }

      if (searchQuery.trim()) {
        const searchable = [
          char.full_name,
          char.nicknames,
          char.universe,
          char.species,
          char.nationality,
          char.pronouns,
          char.appearance,
          char.personality,
          char.backstory,
          char.abilities,
          char.relationships,
          char.family,
          char.goals,
          char.trivia,
          char.additional_notes,
          char.markdown_notes,
          ...Object.entries(char.custom_fields ?? {}).flat(),
        ]
          .filter(Boolean)
          .join(' ');
        if (!matchesSearch(searchable, searchQuery)) return false;
      }

      return true;
    });

    const directionMultiplier = sortDirection === 'asc' ? 1 : -1;

    return [...filtered].sort((a, b) => {
      if (sortField === 'full_name') {
        const nameA = a.full_name.trim() || t('characters:unnamed');
        const nameB = b.full_name.trim() || t('characters:unnamed');
        return compareLocalized(nameA, nameB, activeLanguage) * directionMultiplier;
      }

      if (sortField === 'universe') {
        const uniA = a.universe?.trim() || '';
        const uniB = b.universe?.trim() || '';
        const uniCmp = compareLocalized(uniA, uniB, activeLanguage);
        if (uniCmp !== 0) return uniCmp * directionMultiplier;
        return compareLocalized(
          a.full_name.trim() || t('characters:unnamed'),
          b.full_name.trim() || t('characters:unnamed'),
          activeLanguage
        );
      }

      const timeA = new Date(a[sortField]).getTime();
      const timeB = new Date(b[sortField]).getTime();
      return (timeA - timeB) * directionMultiplier;
    });
  }, [
    characters,
    favoritesOnly,
    selectedFolderId,
    selectedTagId,
    selectedUniverse,
    searchQuery,
    sortField,
    sortDirection,
    activeLanguage,
    t,
  ]);

  function handleViewModeChange(next: DocumentViewMode) {
    setViewMode(next);
    try {
      window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }

  function handleClearFilters() {
    setSearchQuery('');
    setSelectedFolderId('');
    setSelectedTagId('');
    setSelectedUniverse('');
    setFavoritesOnly(false);
    setSearchParams({}, { replace: true });
  }

  async function handleToggleFavorite(char: CharacterWithTags) {
    if (!user) return;
    const nextValue = !char.is_favorite;
    setCharacters((prev) =>
      prev.map((item) =>
        item.id === char.id ? { ...item, is_favorite: nextValue } : item
      )
    );
    try {
      await toggleCharacterFavorite(user.id, char.id, nextValue);
      bumpDataVersion();
      showToast(
        nextValue
          ? t('characters:toasts.favorited')
          : t('characters:toasts.unfavorited')
      );
    } catch (error) {
      setCharacters((prev) =>
        prev.map((item) =>
          item.id === char.id ? { ...item, is_favorite: !nextValue } : item
        )
      );
      const code = mapToErrorCode(error, 'character_save');
      showToast(t(`errors:${code}`), 'error');
    }
  }

  async function handleDuplicate(char: CharacterWithTags) {
    if (!user) return;
    try {
      const created = await duplicateCharacter(
        user.id,
        char,
        t('characters:detail.copySuffix')
      );
      setCharacters((prev) => [created, ...prev]);
      bumpDataVersion();
      showToast(t('characters:toasts.duplicated'));
    } catch (error) {
      const code = mapToErrorCode(error, 'character_save');
      showToast(t(`errors:${code}`), 'error');
    }
  }

  async function handleConfirmDelete() {
    if (!user || !deletingTarget) return;
    setDeletingBusy(true);
    try {
      const deletedName =
        deletingTarget.full_name.trim() || t('characters:unnamed');
      await deleteCharacter(user.id, deletingTarget);
      setCharacters((prev) =>
        prev.filter((item) => item.id !== deletingTarget.id)
      );
      bumpDataVersion();
      showToast(t('characters:toasts.deleted', { name: deletedName }));
      setDeletingTarget(null);
    } catch (error) {
      const code = mapToErrorCode(error, 'character_delete');
      showToast(t(`errors:${code}`), 'error');
    } finally {
      setDeletingBusy(false);
    }
  }

  const initialLoading = loading && !hasLoadedRef.current;

  return (
    <>
      <div className="space-y-6">
        {/* Header */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                {t('characters:title')}
              </h1>
              <span
                className={`inline-flex items-center rounded-full border border-border bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-ink-muted ${initialLoading ? 'invisible' : ''}`}
              >
                {t('characters:count', { count: filteredCharacters.length })}
              </span>
            </div>
            <p className="text-sm text-ink-muted">{t('characters:subtitle')}</p>
          </div>

          <Link
            to="/characters/new"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover sm:py-2"
          >
            <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('characters:actions.newCharacter')}</span>
          </Link>
        </header>

        {/* Search, Filters & View Controls */}
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-3.5 shadow-xs sm:p-4">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
            {/* Search input */}
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={t('characters:filters.searchPlaceholder')}
                aria-label={t('characters:filters.searchAriaLabel')}
                className="h-9 w-full rounded-lg border border-border bg-paper pr-8 pl-9 text-sm text-ink placeholder:text-ink-muted/75 focus:border-accent focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t('characters:filters.clearSearch')}
                  className="absolute top-1/2 right-2 inline-flex -translate-y-1/2 items-center justify-center rounded p-0.5 text-ink-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Sort + View toggles */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={sortField}
                onChange={(event) =>
                  setSortField(event.target.value as CharacterSortField)
                }
                aria-label={t('characters:sort.label')}
                className="h-9 rounded-lg border border-border bg-paper px-2.5 text-xs font-medium text-ink focus:border-accent focus:outline-none"
              >
                <option value="updated_at">{t('characters:sort.updated_at')}</option>
                <option value="created_at">{t('characters:sort.created_at')}</option>
                <option value="full_name">{t('characters:sort.full_name')}</option>
                <option value="universe">{t('characters:sort.universe')}</option>
              </select>

              <button
                type="button"
                onClick={() =>
                  setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))
                }
                aria-label={
                  sortDirection === 'asc'
                    ? t('characters:sort.directionAsc')
                    : t('characters:sort.directionDesc')
                }
                title={
                  sortDirection === 'asc'
                    ? t('characters:sort.directionAsc')
                    : t('characters:sort.directionDesc')
                }
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-paper text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
              >
                {sortDirection === 'asc' ? (
                  <ArrowUpAZ className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ArrowDownAZ className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              <div className="inline-flex rounded-lg border border-border bg-paper p-0.5">
                <button
                  type="button"
                  onClick={() => handleViewModeChange('grid')}
                  aria-label={t('characters:view.grid')}
                  aria-pressed={viewMode === 'grid'}
                  title={t('characters:view.grid')}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-accent-soft text-accent'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleViewModeChange('list')}
                  aria-label={t('characters:view.list')}
                  aria-pressed={viewMode === 'list'}
                  title={t('characters:view.list')}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                    viewMode === 'list'
                      ? 'bg-accent-soft text-accent'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <ListIcon className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Filter pills row */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedFolderId}
              onChange={(event) => setSelectedFolderId(event.target.value)}
              aria-label={t('characters:filters.folderLabel')}
              className="h-8 max-w-full rounded-lg border border-border bg-paper px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
            >
              <option value="">{t('characters:filters.allFolders')}</option>
              {folderOptions.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {'· '.repeat(Math.min(folder.depth, 4))}
                  {folder.name}
                </option>
              ))}
            </select>

            <select
              value={selectedTagId}
              onChange={(event) => setSelectedTagId(event.target.value)}
              aria-label={t('characters:filters.tagLabel')}
              className="h-8 max-w-full rounded-lg border border-border bg-paper px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
            >
              <option value="">{t('characters:filters.allTags')}</option>
              {sortedTags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
            </select>

            <select
              value={selectedUniverse}
              onChange={(event) => setSelectedUniverse(event.target.value)}
              aria-label={t('characters:filters.universeLabel')}
              className="h-8 max-w-full rounded-lg border border-border bg-paper px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
            >
              <option value="">{t('characters:filters.allUniverses')}</option>
              {universeOptions.map((universe) => (
                <option key={universe} value={universe}>
                  {universe}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setFavoritesOnly((prev) => !prev)}
              aria-pressed={favoritesOnly}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                favoritesOnly
                  ? 'border-warning/60 bg-warning-soft text-ink'
                  : 'border-border bg-paper text-ink-muted hover:bg-surface-muted hover:text-ink'
              }`}
            >
              <Star
                className={`h-3.5 w-3.5 ${
                  favoritesOnly ? 'fill-warning text-warning' : ''
                }`}
                aria-hidden="true"
              />
              <span>{t('characters:filters.favoritesOnly')}</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-accent hover:bg-accent-soft/60"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('characters:filters.clearFilters')}</span>
              </button>
            )}
          </div>
        </section>

        {/* Error banner */}
        {errorCode && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-ink"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle
                className="h-4 w-4 shrink-0 text-danger"
                aria-hidden="true"
              />
              <span>{t(`errors:${errorCode}` as 'errors:unknown_error')}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadCharacters()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('common:actions.continue')}</span>
            </button>
          </div>
        )}

        {/* Collection results */}
        {initialLoading ? (
          <LibrarySkeleton viewMode={viewMode} />
        ) : filteredCharacters.length === 0 ? (
          <div aria-busy={loading} className="lk-library-results relative rounded-2xl border border-dashed border-border bg-surface/60 px-6 py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
              <Users className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-serif text-xl font-semibold text-ink">
              {hasActiveFilters
                ? t('characters:empty.filteredTitle')
                : t('characters:empty.title')}
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-muted">
              {hasActiveFilters
                ? t('characters:empty.filteredDescription')
                : t('characters:empty.description')}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>{t('characters:filters.clearFilters')}</span>
                </button>
              ) : (
                <Link
                  to="/characters/new"
                  className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>{t('characters:actions.createFirst')}</span>
                </Link>
              )}
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          /* Grid View */
          <div aria-busy={loading} className="lk-library-results relative grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCharacters.map((char) => {
              const displayName = char.full_name.trim() || t('characters:unnamed');
              const folder = char.folder_id ? folderMap.get(char.folder_id) : null;
              const charTags = char.tag_ids
                .map((id) => tagMap.get(id))
                .filter((tag): tag is NonNullable<typeof tag> => Boolean(tag));

              return (
                <article
                  key={char.id}
                  className="lk-card group flex flex-col justify-between rounded-2xl border border-border bg-surface p-4 shadow-xs hover:border-accent/50 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-start gap-3">
                      <Link to={`/characters/${char.id}`} className="shrink-0">
                        <CharacterAvatar
                          avatarPath={char.avatar_path}
                          name={displayName}
                          size="md"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/characters/${char.id}`}
                            title={displayName}
                            className="line-clamp-2 h-[2lh] min-w-0 flex-1 font-serif text-lg leading-snug font-semibold text-ink transition-colors [overflow-wrap:anywhere] group-hover:text-accent"
                          >
                            {displayName}
                          </Link>
                          <button
                            type="button"
                            onClick={() => void handleToggleFavorite(char)}
                            aria-label={
                              char.is_favorite
                                ? t('characters:actions.unfavorite')
                                : t('characters:actions.favorite')
                            }
                            title={
                              char.is_favorite
                                ? t('characters:actions.unfavorite')
                                : t('characters:actions.favorite')
                            }
                            className="inline-flex shrink-0 items-center justify-center rounded-md p-1 text-ink-muted transition-colors hover:bg-surface-muted hover:text-warning"
                          >
                            <Star
                              className={`h-4 w-4 ${
                                char.is_favorite
                                  ? 'fill-warning text-warning'
                                  : ''
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        </div>

                        {char.nicknames && (
                          <p className="truncate text-xs italic text-ink-muted">
                            {char.nicknames}
                          </p>
                        )}

                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                          {char.universe && (
                            <span className="inline-flex max-w-full items-center gap-1 rounded-md bg-accent-soft/80 px-2 py-0.5 font-medium text-ink">
                              <Sparkles
                                className="h-3 w-3 shrink-0 text-accent"
                                aria-hidden="true"
                              />
                              <span className="truncate">{char.universe}</span>
                            </span>
                          )}
                          {char.pronouns && (
                            <span className="rounded-md bg-surface-muted px-2 py-0.5">
                              {char.pronouns}
                            </span>
                          )}
                          {char.species && (
                            <span className="rounded-md bg-surface-muted px-2 py-0.5">
                              {char.species}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {(char.personality || char.appearance || char.backstory) && (
                      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                        {char.personality || char.appearance || char.backstory}
                      </p>
                    )}

                    {(folder || charTags.length > 0) && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {folder && (
                          <span className="inline-flex max-w-[140px] items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                            <FolderIcon
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">{folder.name}</span>
                          </span>
                        )}
                        {charTags.slice(0, 3).map((tag) => {
                          const color = tag.color ?? TAG_COLOR_SWATCHES[0];
                          return (
                            <span
                              key={tag.id}
                              style={{
                                borderColor: `${color}55`,
                                backgroundColor: `${color}16`,
                              }}
                              className="inline-flex max-w-[120px] items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium text-ink"
                            >
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: color }}
                                aria-hidden="true"
                              />
                              <span className="truncate">{tag.name}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-[11px] text-ink-muted">
                    <span title={formatDateTime(char.updated_at, activeLanguage)}>
                      {t('characters:detail.updatedAt', {
                        time: formatRelativeTime(char.updated_at, activeLanguage),
                      })}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/characters/${char.id}`, {
                            state: { startInEditMode: true },
                          })
                        }
                        aria-label={`${t('characters:actions.edit')}: ${displayName}`}
                        title={t('characters:actions.edit')}
                        className="inline-flex items-center justify-center rounded-md p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDuplicate(char)}
                        aria-label={`${t('characters:actions.duplicate')}: ${displayName}`}
                        title={t('characters:actions.duplicate')}
                        className="inline-flex items-center justify-center rounded-md p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingTarget(char)}
                        aria-label={`${t('characters:actions.delete')}: ${displayName}`}
                        title={t('characters:actions.delete')}
                        className="inline-flex items-center justify-center rounded-md p-1.5 text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          /* List View */
          <div aria-busy={loading} className="lk-library-results relative overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
            <ul className="divide-y divide-border/70">
              {filteredCharacters.map((char) => {
                const displayName = char.full_name.trim() || t('characters:unnamed');
                const folder = char.folder_id ? folderMap.get(char.folder_id) : null;
                return (
                  <li
                    key={char.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-muted/50"
                  >
                    <Link
                      to={`/characters/${char.id}`}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <CharacterAvatar
                        avatarPath={char.avatar_path}
                        name={displayName}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            title={displayName}
                            className="min-w-0 max-w-full truncate font-serif text-base font-semibold text-ink"
                          >
                            {displayName}
                          </span>
                          {char.universe && (
                            <span className="max-w-full truncate rounded-md bg-accent-soft/80 px-2 py-0.5 text-[11px] font-medium text-ink">
                              {char.universe}
                            </span>
                          )}
                          {folder && (
                            <span className="hidden max-w-full items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 text-[11px] text-ink-muted sm:inline-flex">
                              <FolderIcon className="h-3 w-3" aria-hidden="true" />
                              <span className="truncate">{folder.name}</span>
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-ink-muted">
                          {[char.nicknames, char.pronouns, char.species]
                            .filter(Boolean)
                            .join(' · ') ||
                            t('characters:detail.updatedAt', {
                              time: formatRelativeTime(
                                char.updated_at,
                                activeLanguage
                              ),
                            })}
                        </p>
                      </div>
                    </Link>

                    <div className="flex shrink-0 items-center gap-1">
                      <span
                        className="mr-2 hidden text-xs text-ink-muted md:inline"
                        title={formatDateTime(char.updated_at, activeLanguage)}
                      >
                        {formatRelativeTime(char.updated_at, activeLanguage)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleToggleFavorite(char)}
                        aria-label={
                          char.is_favorite
                            ? t('characters:actions.unfavorite')
                            : t('characters:actions.favorite')
                        }
                        className="rounded-md p-1.5 text-ink-muted hover:bg-surface-muted hover:text-warning"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            char.is_favorite ? 'fill-warning text-warning' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/characters/${char.id}`, {
                            state: { startInEditMode: true },
                          })
                        }
                        aria-label={`${t('characters:actions.edit')}: ${displayName}`}
                        title={t('characters:actions.edit')}
                        className="rounded-md p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDuplicate(char)}
                        aria-label={`${t('characters:actions.duplicate')}: ${displayName}`}
                        title={t('characters:actions.duplicate')}
                        className="rounded-md p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                      >
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingTarget(char)}
                        aria-label={`${t('characters:actions.delete')}: ${displayName}`}
                        title={t('characters:actions.delete')}
                        className="rounded-md p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        title={t('characters:deleteDialog.title', {
          name: deletingTarget?.full_name.trim() || t('characters:unnamed'),
        })}
        description={t('characters:deleteDialog.description')}
        confirmLabel={t('characters:deleteDialog.confirm')}
        destructive
        busy={deletingBusy}
        onConfirm={() => void handleConfirmDelete()}
        onClose={() => setDeletingTarget(null)}
      />
    </>
  );
}
