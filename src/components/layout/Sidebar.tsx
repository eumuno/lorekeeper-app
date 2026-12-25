import { useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder as FolderIcon,
  FolderOpen,
  FolderPlus,
  Home,
  Pencil,
  Plus,
  Settings,
  Star,
  Tag as TagIcon,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useLibrary } from '../../contexts/LibraryContext';
import { getActiveLanguage } from '../../i18n';
import { buildFolderTree } from '../../services/folderService';
import {
  TAG_COLOR_SWATCHES,
  type Folder,
  type FolderTreeNode,
} from '../../types/library';
import { compareLocalized } from '../../utils/formatters';

interface SidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onCreateFolder: (parentId: string | null) => void;
  onRenameFolder: (folder: Folder) => void;
  onDeleteFolder: (folder: Folder) => void;
  onOpenTagManager: () => void;
}

interface FolderTreeBranchProps {
  node: FolderTreeNode;
  activeFolderId: string | null;
  expandedIds: Set<string>;
  onToggleExpand: (folderId: string) => void;
  onSelectFolder: () => void;
  onCreateSubfolder: (parentId: string) => void;
  onRenameFolder: (folder: Folder) => void;
  onDeleteFolder: (folder: Folder) => void;
}

function FolderTreeBranch({
  node,
  activeFolderId,
  expandedIds,
  onToggleExpand,
  onSelectFolder,
  onCreateSubfolder,
  onRenameFolder,
  onDeleteFolder,
}: FolderTreeBranchProps) {
  const { t } = useTranslation(['documents', 'common']);
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);
  const isActive = activeFolderId === node.id;

  return (
    <li>
      <div
        className={`group flex items-center gap-1 rounded-lg py-1 pr-1 text-sm transition-colors ${
          isActive
            ? 'bg-accent-soft font-medium text-ink'
            : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
        }`}
        style={{ paddingLeft: `${Math.min(node.depth, 6) * 14 + 6}px` }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggleExpand(node.id)}
            aria-label={
              isExpanded
                ? t('documents:folders.collapseAria', { name: node.name })
                : t('documents:folders.expandAria', { name: node.name })
            }
            aria-expanded={isExpanded}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-ink-muted hover:bg-border/40 hover:text-ink"
          >
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        ) : (
          <span className="h-5 w-5 shrink-0" aria-hidden="true" />
        )}

        <Link
          to={`/documents?folder=${encodeURIComponent(node.id)}`}
          onClick={onSelectFolder}
          className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5"
        >
          {isActive || isExpanded ? (
            <FolderOpen
              className={`h-4 w-4 shrink-0 ${isActive ? 'text-accent' : 'text-ink-muted'}`}
              aria-hidden="true"
            />
          ) : (
            <FolderIcon
              className="h-4 w-4 shrink-0 text-ink-muted"
              aria-hidden="true"
            />
          )}
          <span className="truncate">{node.name}</span>
        </Link>

        <div className="flex shrink-0 items-center opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
          <button
            type="button"
            onClick={() => onCreateSubfolder(node.id)}
            aria-label={`${t('documents:actions.newSubfolder')}: ${node.name}`}
            title={t('documents:actions.newSubfolder')}
            className="rounded p-1 text-ink-muted hover:bg-border/50 hover:text-ink"
          >
            <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onRenameFolder(node)}
            aria-label={`${t('documents:actions.rename')}: ${node.name}`}
            title={t('documents:actions.rename')}
            className="rounded p-1 text-ink-muted hover:bg-border/50 hover:text-ink"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteFolder(node)}
            aria-label={`${t('common:actions.delete')}: ${node.name}`}
            title={t('common:actions.delete')}
            className="rounded p-1 text-ink-muted hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {hasChildren && isExpanded && (
        <ul className="mt-0.5 space-y-0.5">
          {node.children.map((child) => (
            <FolderTreeBranch
              key={child.id}
              node={child}
              activeFolderId={activeFolderId}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
              onSelectFolder={onSelectFolder}
              onCreateSubfolder={onCreateSubfolder}
              onRenameFolder={onRenameFolder}
              onDeleteFolder={onDeleteFolder}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function Sidebar({
  collapsed,
  mobileOpen,
  onCloseMobile,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onOpenTagManager,
}: SidebarProps) {
  const { t } = useTranslation(['common', 'documents']);
  const { displayUsername } = useAuth();
  const { folders, tags } = useLibrary();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const activeLanguage = getActiveLanguage();

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const folderTree = useMemo(
    () => buildFolderTree(folders, activeLanguage),
    [folders, activeLanguage]
  );

  const sortedTags = useMemo(
    () =>
      [...tags].sort((a, b) => compareLocalized(a.name, b.name, activeLanguage)),
    [tags, activeLanguage]
  );

  const isDocumentsRoute = location.pathname === '/documents';
  const activeView = isDocumentsRoute ? searchParams.get('view') : null;
  const activeFilter = isDocumentsRoute ? searchParams.get('filter') : null;
  const activeFolderId = isDocumentsRoute ? searchParams.get('folder') : null;
  const activeTagId = isDocumentsRoute ? searchParams.get('tag') : null;
  const isTrashView =
    isDocumentsRoute && (activeView === 'trash' || activeFilter === 'trash');

  function toggleExpand(folderId: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  }

  function handleCreateSubfolder(parentId: string) {
    setExpandedIds((prev) => new Set(prev).add(parentId));
    onCreateFolder(parentId);
  }

  const navItems = [
    {
      to: '/',
      label: t('common:nav.home'),
      icon: Home,
      active: location.pathname === '/',
    },
    {
      to: '/documents',
      label: t('common:nav.documents'),
      icon: FileText,
      active:
        isDocumentsRoute &&
        !isTrashView &&
        !activeFilter &&
        !activeFolderId &&
        !activeTagId,
    },
    {
      to: '/characters',
      label: t('common:nav.characters'),
      icon: Users,
      active: location.pathname.startsWith('/characters'),
    },
    {
      to: '/documents?filter=favorites',
      label: t('common:nav.favorites'),
      icon: Star,
      active:
        isDocumentsRoute &&
        !isTrashView &&
        activeFilter === 'favorites' &&
        !activeFolderId,
    },
    {
      to: '/documents?view=trash',
      label: t('common:nav.trash'),
      icon: Trash2,
      active: isTrashView,
    },
  ];

  const showLabels = mobileOpen || !collapsed;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-surface">
      {/* Brand header */}
      <div
        className={`flex h-16 shrink-0 items-center border-b border-border px-3 ${
          showLabels ? 'justify-between' : 'justify-center'
        }`}
      >
        <Link
          to="/"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5 overflow-hidden"
          title={t('common:appName')}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          {showLabels && (
            <span className="truncate font-serif text-xl font-semibold tracking-tight text-ink">
              {t('common:appName')}
            </span>
          )}
        </Link>

        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={t('common:nav.closeMenu')}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Scrollable navigation body */}
      <nav
        aria-label={t('common:nav.sidebarAriaLabel')}
        className="flex-1 space-y-6 overflow-y-auto px-2.5 py-4"
      >
        {/* Core navigation */}
        <ul className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <Link
                  to={item.to}
                  onClick={onCloseMobile}
                  title={showLabels ? undefined : item.label}
                  aria-label={showLabels ? undefined : item.label}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                    showLabels ? '' : 'justify-center'
                  } ${
                    item.active
                      ? 'bg-accent-soft text-ink'
                      : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      item.active ? 'text-accent' : 'text-ink-muted'
                    }`}
                    aria-hidden="true"
                  />
                  {showLabels && <span className="truncate">{item.label}</span>}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Folders tree */}
        {showLabels && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                {t('documents:folders.sectionTitle')}
              </span>
              <button
                type="button"
                onClick={() => onCreateFolder(null)}
                aria-label={t('documents:actions.newFolder')}
                title={t('documents:actions.newFolder')}
                className="rounded-md p-1 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {folderTree.length === 0 ? (
              <p className="px-2.5 py-1.5 text-xs text-ink-muted/80">
                {t('documents:folders.empty')}
              </p>
            ) : (
              <ul className="space-y-0.5">
                {folderTree.map((node) => (
                  <FolderTreeBranch
                    key={node.id}
                    node={node}
                    activeFolderId={activeFolderId}
                    expandedIds={expandedIds}
                    onToggleExpand={toggleExpand}
                    onSelectFolder={onCloseMobile}
                    onCreateSubfolder={handleCreateSubfolder}
                    onRenameFolder={onRenameFolder}
                    onDeleteFolder={onDeleteFolder}
                  />
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Tags list */}
        {showLabels && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                {t('documents:tags.sectionTitle')}
              </span>
              <button
                type="button"
                onClick={onOpenTagManager}
                aria-label={t('documents:actions.manageTags')}
                title={t('documents:actions.manageTags')}
                className="rounded-md p-1 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {sortedTags.length === 0 ? (
              <p className="px-2.5 py-1.5 text-xs text-ink-muted/80">
                {t('documents:tags.empty')}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5 px-2 pt-0.5">
                {sortedTags.map((tag) => {
                  const isActive = activeTagId === tag.id;
                  const tagColor = tag.color ?? TAG_COLOR_SWATCHES[0];
                  return (
                    <Link
                      key={tag.id}
                      to={`/documents?tag=${encodeURIComponent(tag.id)}`}
                      onClick={onCloseMobile}
                      style={{
                        borderColor: isActive ? tagColor : `${tagColor}4D`,
                        backgroundColor: isActive
                          ? `${tagColor}2B`
                          : `${tagColor}14`,
                      }}
                      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                        isActive ? 'text-ink' : 'text-ink/85 hover:text-ink'
                      }`}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: tagColor }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{tag.name}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Compact icon shortcuts when collapsed on desktop */}
        {!showLabels && (
          <div className="space-y-1 border-t border-border pt-3">
            <button
              type="button"
              onClick={() => onCreateFolder(null)}
              title={t('documents:actions.newFolder')}
              aria-label={t('documents:actions.newFolder')}
              className="flex w-full items-center justify-center rounded-lg p-2 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onOpenTagManager}
              title={t('documents:actions.manageTags')}
              aria-label={t('documents:actions.manageTags')}
              className="flex w-full items-center justify-center rounded-lg p-2 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
            >
              <TagIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </nav>

      {/* Footer: Settings + User */}
      <div className="shrink-0 space-y-1 border-t border-border p-2.5">
        <Link
          to="/settings"
          onClick={onCloseMobile}
          title={showLabels ? undefined : t('common:nav.settings')}
          aria-label={showLabels ? undefined : t('common:nav.settings')}
          className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
            showLabels ? '' : 'justify-center'
          } ${
            location.pathname === '/settings'
              ? 'bg-accent-soft text-ink'
              : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
          }`}
        >
          <Settings
            className={`h-4 w-4 shrink-0 ${
              location.pathname === '/settings' ? 'text-accent' : 'text-ink-muted'
            }`}
            aria-hidden="true"
          />
          {showLabels && (
            <span className="truncate">{t('common:nav.settings')}</span>
          )}
        </Link>

        {showLabels && displayUsername && (
          <div className="truncate px-2.5 py-1 font-mono text-xs text-ink-muted">
            @{displayUsername}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={`lk-no-print hidden shrink-0 border-r border-border transition-[width] duration-200 lg:block ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="lk-no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-ink/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-border bg-surface shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
