// Author: EuMuno (@eumuno)

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Outlet,
  useLocation,
  useMatch,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import {
  AlertTriangle,
  FilePlus2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useLibrary } from '../../contexts/LibraryContext';
import { useNavigationGuard } from '../../contexts/NavigationGuardContext';
import { useToast } from '../../contexts/ToastContext';
import { getActiveLanguage } from '../../i18n';
import { createDocument } from '../../services/documentService';
import {
  getFolderDeleteImpact,
  type FolderDeleteImpact,
} from '../../services/folderService';
import type { Folder } from '../../types/library';
import { mapToErrorCode } from '../../utils/errorMapper';
import { formatNumber } from '../../utils/formatters';
import {
  clearAllUserLocalDrafts,
  countUserLocalDrafts,
} from '../../utils/localDraft';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { LanguageSwitcher } from '../common/LanguageSwitcher';
import { MarkdownGuidePrompt } from '../common/MarkdownGuidePrompt';
import { SignOutDraftsDialog } from '../common/SignOutDraftsDialog';
import { ThemeToggle } from '../common/ThemeToggle';
import { WhatsNewModal } from '../updates/WhatsNewModal';
import { FolderModal } from '../library/FolderModal';
import { QuickCharacterModal } from '../library/QuickCharacterModal';
import { TagManagerModal } from '../library/TagManagerModal';
import { Sidebar } from './Sidebar';

const SIDEBAR_STORAGE_KEY = 'lorekeeper_sidebar_collapsed';

export function AppShell() {
  const { t } = useTranslation(['common', 'documents', 'errors']);
  const {
    user,
    signOut,
    languageSyncWarning,
    languageSyncError,
    dismissLanguageSyncWarning,
  } = useAuth();
  const { removeFolder, bumpDataVersion } = useLibrary();
  const { requestNavigation } = useNavigationGuard();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isDocumentEditor = Boolean(useMatch('/documents/:id'));

  const [librarySidebarCollapsed, setLibrarySidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [editorSidebarCollapsed, setEditorSidebarCollapsed] = useState(true);
  const sidebarCollapsed = isDocumentEditor ? editorSidebarCollapsed : librarySidebarCollapsed;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutDraftCount, setSignOutDraftCount] = useState<number | null>(null);
  const [creatingDoc, setCreatingDoc] = useState(false);

  const isDocumentsPage = location.pathname === '/documents';
  const urlQuery = isDocumentsPage ? (searchParams.get('q') ?? '') : '';
  const [searchValue, setSearchValue] = useState(urlQuery);

  useEffect(() => {
    setSearchValue(urlQuery);
  }, [location.pathname, urlQuery]);

  useEffect(() => {
    if (!isDocumentEditor) setEditorSidebarCollapsed(true);
  }, [isDocumentEditor]);

  useEffect(() => {
    setMobileMenuOpen(false);
    setMobileSearchOpen(false);
  }, [location.pathname]);

  // Modal states managed at shell level
  const [folderModalState, setFolderModalState] = useState<{
    open: boolean;
    mode: 'create' | 'rename';
    parentId: string | null;
    target: Folder | null;
  }>({ open: false, mode: 'create', parentId: null, target: null });
  const [deletingFolder, setDeletingFolder] = useState<Folder | null>(null);
  const [deletingFolderImpact, setDeletingFolderImpact] =
    useState<FolderDeleteImpact | null>(null);
  const [deletingFolderBusy, setDeletingFolderBusy] = useState(false);
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [characterModalOpen, setCharacterModalOpen] = useState(false);

  const activeLanguage = getActiveLanguage();

  useEffect(() => {
    if (!deletingFolder || !user?.id) {
      setDeletingFolderImpact(null);
      return;
    }

    let active = true;
    setDeletingFolderImpact(null);

    void getFolderDeleteImpact(user.id, deletingFolder.id)
      .then((impact) => {
        if (active) setDeletingFolderImpact(impact);
      })
      .catch(() => {
        if (active) setDeletingFolderImpact(null);
      });

    return () => {
      active = false;
    };
  }, [deletingFolder, user?.id]);

  const deleteFolderDescription = useMemo(() => {
    if (!deletingFolderImpact) {
      return t('documents:folders.deleteDescription');
    }

    const { subfolders, documents, characters } = deletingFolderImpact;
    if (subfolders === 0 && documents === 0 && characters === 0) {
      return t('documents:folders.deleteEmptyDescription');
    }

    const parts: string[] = [];
    if (subfolders > 0) {
      parts.push(
        t('documents:folders.impactSubfolder', {
          count: subfolders,
          formattedCount: formatNumber(subfolders, activeLanguage),
        })
      );
    }
    if (documents > 0) {
      parts.push(
        t('documents:folders.impactDocument', {
          count: documents,
          formattedCount: formatNumber(documents, activeLanguage),
        })
      );
    }
    if (characters > 0) {
      parts.push(
        t('documents:folders.impactCharacter', {
          count: characters,
          formattedCount: formatNumber(characters, activeLanguage),
        })
      );
    }

    const formattedItems =
      typeof Intl !== 'undefined' && typeof Intl.ListFormat === 'function'
        ? new Intl.ListFormat(activeLanguage, {
            style: 'long',
            type: 'conjunction',
          }).format(parts)
        : parts.join(', ');

    return t('documents:folders.deleteImpactDescription', {
      items: formattedItems,
    });
  }, [deletingFolderImpact, activeLanguage, t]);

  function toggleSidebarCollapse() {
    if (isDocumentEditor) {
      setEditorSidebarCollapsed((collapsed) => !collapsed);
      return;
    }

    const next = !librarySidebarCollapsed;
    setLibrarySidebarCollapsed(next);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
  }

  function handleGlobalSearch(event: FormEvent) {
    event.preventDefault();
    const trimmed = searchValue.trim();
    const params = new URLSearchParams();
    if (trimmed) {
      params.set('q', trimmed);
    }
    const qs = params.toString();
    const target = qs ? `/documents?${qs}` : '/documents';
    setMobileSearchOpen(false);
    requestNavigation(() => navigate(target));
  }

  function handleClearGlobalSearch() {
    setSearchValue('');
    if (location.pathname === '/documents' && searchParams.has('q')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('q');
      const qs = nextParams.toString();
      navigate(qs ? `/documents?${qs}` : '/documents', { replace: true });
    }
  }

  async function createAndNavigateToNewDocument() {
    if (!user || creatingDoc) return;
    setCreatingDoc(true);
    try {
      const activeFolderId =
        location.pathname === '/documents' ? searchParams.get('folder') : null;
      const created = await createDocument(user.id, {
        folderId: activeFolderId,
      });
      bumpDataVersion();
      showToast(t('documents:toasts.created'));
      navigate(`/documents/${created.id}`, {
        state: { startInEditMode: true },
      });
    } catch (error) {
      const code = mapToErrorCode(error, 'document_save');
      showToast(t(`errors:${code}`), 'error');
    } finally {
      setCreatingDoc(false);
    }
  }

  function handleQuickNewDocument() {
    if (!user || creatingDoc) return;
    requestNavigation(() => {
      void createAndNavigateToNewDocument();
    });
  }

  async function handleConfirmDeleteFolder() {
    if (!deletingFolder) return;
    setDeletingFolderBusy(true);
    try {
      const deletedId = deletingFolder.id;
      const deletedName = deletingFolder.name;
      await removeFolder(deletingFolder);
      showToast(t('documents:folders.deletedToast', { name: deletedName }));
      setDeletingFolder(null);
      if (
        location.pathname === '/documents' &&
        searchParams.get('folder') === deletedId
      ) {
        navigate('/documents', { replace: true });
      }
    } catch (error) {
      const code = mapToErrorCode(error, 'folder_delete');
      showToast(t(`errors:${code}`), 'error');
    } finally {
      setDeletingFolderBusy(false);
    }
  }

  async function performSignOut(clearDrafts: boolean) {
    setSigningOut(true);
    try {
      if (clearDrafts && user) {
        clearAllUserLocalDrafts(user.id);
      }
      setSignOutDraftCount(null);
      await signOut();
      navigate('/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  function handleSignOutClick() {
    if (signingOut) return;
    if (user) {
      const draftCount = countUserLocalDrafts(user.id);
      if (draftCount > 0) {
        setSignOutDraftCount(draftCount);
        return;
      }
    }
    void performSignOut(false);
  }

  return (
    <div className="lk-app-shell flex min-h-screen bg-paper text-ink print:block print:min-h-0 print:bg-white print:text-[#111827]">
      <Sidebar
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onCreateFolder={(parentId) =>
          setFolderModalState({
            open: true,
            mode: 'create',
            parentId,
            target: null,
          })
        }
        onRenameFolder={(folder) =>
          setFolderModalState({
            open: true,
            mode: 'rename',
            parentId: folder.parent_id,
            target: folder,
          })
        }
        onDeleteFolder={(folder) => setDeletingFolder(folder)}
        onOpenTagManager={() => setTagManagerOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="lk-no-print sticky top-0 z-30 border-b border-border bg-paper/95 backdrop-blur">
          <div className="flex h-14 items-center justify-between gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6">
            {/* Left: Sidebar toggle + Global Search */}
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label={t('common:nav.openMenu')}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink lg:hidden"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={toggleSidebarCollapse}
                aria-label={
                  sidebarCollapsed
                    ? t('common:nav.expandSidebar')
                    : t('common:nav.collapseSidebar')
                }
                title={
                  sidebarCollapsed
                    ? t('common:nav.expandSidebar')
                    : t('common:nav.collapseSidebar')
                }
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink lg:flex"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              {/* Mobile search toggle */}
              <button
                type="button"
                onClick={() => setMobileSearchOpen((prev) => !prev)}
                aria-label={
                  mobileSearchOpen
                    ? t('common:search.closeSearch')
                    : t('common:search.openSearch')
                }
                aria-expanded={mobileSearchOpen}
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors md:hidden ${
                  mobileSearchOpen || searchValue
                    ? 'border-accent bg-accent-soft text-ink'
                    : 'border-border bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink'
                }`}
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>

              {/* Desktop inline search */}
              <form
                onSubmit={handleGlobalSearch}
                className="relative hidden min-w-0 max-w-xl flex-1 md:block"
                role="search"
              >
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchValue}
                  onChange={(event) => setSearchValue(event.target.value)}
                  placeholder={t('common:search.globalPlaceholder')}
                  aria-label={t('common:search.globalAriaLabel')}
                  className="h-10 w-full rounded-xl border-[1.5px] border-ink/25 bg-surface pr-8 pl-9 text-sm text-ink placeholder:text-ink-muted/75 focus:border-accent focus:outline-none"
                />
                {searchValue && (
                  <button
                    type="button"
                    onClick={handleClearGlobalSearch}
                    aria-label={t('common:search.clearAriaLabel')}
                    className="absolute top-1/2 right-2 inline-flex -translate-y-1/2 items-center justify-center rounded p-0.5 text-ink-muted hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </form>
            </div>

            {/* Right: Theme segmented pill + Primary shortcuts + Language + Sign out */}
            <div className="flex shrink-0 items-center gap-1 min-[380px]:gap-1.5 sm:gap-2">
              <ThemeToggle />

              <span
                className="hidden h-5 w-px bg-border sm:inline-block"
                aria-hidden="true"
              />

              {!isDocumentsPage && (
                <button
                  type="button"
                  disabled={creatingDoc}
                  onClick={() => void handleQuickNewDocument()}
                  title={t('common:topBar.newDocument')}
                  aria-label={t('common:topBar.newDocument')}
                  className="hidden h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted disabled:opacity-60 sm:inline-flex sm:px-3"
                >
                  <FilePlus2 className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                  <span className="hidden xl:inline">
                    {t('common:topBar.newDocument')}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  requestNavigation(() => navigate('/characters/new'))
                }
                title={t('common:topBar.newCharacter')}
                aria-label={t('common:topBar.newCharacter')}
                className="hidden h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted sm:inline-flex sm:px-3"
              >
                <UserPlus
                  className="h-4 w-4 shrink-0 text-ink-muted"
                  aria-hidden="true"
                />
                <span className="hidden xl:inline">
                  {t('common:topBar.newCharacter')}
                </span>
              </button>

              <LanguageSwitcher />

              <button
                type="button"
                disabled={signingOut}
                onClick={handleSignOutClick}
                aria-label={t('common:nav.signOut')}
                title={t('common:nav.signOut')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted disabled:opacity-60"
              >
                <LogOut className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                <span className="hidden lg:inline">
                  {signingOut
                    ? t('common:nav.signingOut')
                    : t('common:nav.signOut')}
                </span>
              </button>
            </div>
          </div>

          {/* Mobile collapsible search row */}
          {mobileSearchOpen && (
            <div className="border-t border-border px-3 py-2.5 md:hidden">
              <form
                onSubmit={handleGlobalSearch}
                className="relative w-full"
                role="search"
              >
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  autoFocus
                  value={searchValue}
                  onChange={(event) => setSearchValue(event.target.value)}
                  placeholder={t('common:search.globalPlaceholder')}
                  aria-label={t('common:search.globalAriaLabel')}
                  className="h-9 w-full rounded-lg border border-border bg-paper pr-8 pl-9 text-sm text-ink placeholder:text-ink-muted/75 focus:border-accent focus:outline-none"
                />
                {searchValue && (
                  <button
                    type="button"
                    onClick={handleClearGlobalSearch}
                    aria-label={t('common:search.clearAriaLabel')}
                    className="absolute top-1/2 right-2 inline-flex -translate-y-1/2 items-center justify-center rounded p-0.5 text-ink-muted hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </form>
            </div>
          )}
        </header>

        {languageSyncWarning && (
          <div className="lk-no-print border-b border-warning/30 bg-warning-soft">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 text-xs text-ink sm:px-6">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className="h-4 w-4 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <span>
                  {t('common:language.syncWarning')}
                  {languageSyncError ? ` ${t(`errors:${languageSyncError}`)}` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={dismissLanguageSyncWarning}
                aria-label={t('common:actions.close')}
                className="inline-flex shrink-0 items-center justify-center rounded p-1 text-ink-muted hover:bg-border/40 hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <Outlet />
      </div>

      {/* Shell-level modals */}
      <MarkdownGuidePrompt />
      <WhatsNewModal />
      <FolderModal
        open={folderModalState.open}
        mode={folderModalState.mode}
        initialParentId={folderModalState.parentId}
        targetFolder={folderModalState.target}
        onClose={() =>
          setFolderModalState((prev) => ({ ...prev, open: false }))
        }
      />

      <SignOutDraftsDialog
        open={signOutDraftCount !== null}
        draftCount={signOutDraftCount ?? 0}
        busy={signingOut}
        onKeepAndSignOut={() => performSignOut(false)}
        onClearAndSignOut={() => performSignOut(true)}
        onClose={() => setSignOutDraftCount(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingFolder)}
        title={t('documents:folders.deleteTitle', {
          name: deletingFolder?.name ?? '',
        })}
        description={deleteFolderDescription}
        confirmLabel={t('documents:folders.deleteConfirm')}
        destructive
        busy={deletingFolderBusy}
        onConfirm={handleConfirmDeleteFolder}
        onClose={() => setDeletingFolder(null)}
      />

      <TagManagerModal
        open={tagManagerOpen}
        onClose={() => setTagManagerOpen(false)}
      />

      <QuickCharacterModal
        open={characterModalOpen}
        onClose={() => setCharacterModalOpen(false)}
        onCreated={(created) => navigate(`/characters/${created.id}`)}
      />
    </div>
  );
}
