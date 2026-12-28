// Author: EuMuno (@eumuno)

import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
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
import { useNavigationGuard } from '../../contexts/NavigationGuardContext';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { useExitTransition } from '../../hooks/useExitTransition';
import { getActiveLanguage } from '../../i18n';
import { buildFolderTree, getFolderBreadcrumb } from '../../services/folderService';
import {
  TAG_COLOR_SWATCHES,
  type Folder,
  type FolderTreeNode,
} from '../../types/library';
import { compareLocalized } from '../../utils/formatters';
import { BrandLogo } from '../common/BrandLogo';
import { UserAvatar } from '../common/UserAvatar';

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
  onSelectFolder: (event: ReactMouseEvent<HTMLAnchorElement>, to: string) => void;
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
        className={`group flex items-center gap-1 rounded-full py-1 pr-1.5 text-sm transition-colors ${
          isActive
            ? 'bg-[#333333] font-semibold text-white ring-1 ring-inset ring-[#777777]'
            : 'text-[#BDBDBD] hover:bg-[#232323] hover:text-white'
        }`}
        style={{ paddingLeft: `${Math.min(node.depth, 5) * 12 + 8}px` }}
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
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#8C8C8C] hover:bg-[#333333] hover:text-white"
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
          onClick={(event) =>
            onSelectFolder(event, `/documents?folder=${encodeURIComponent(node.id)}`)
          }
          aria-current={isActive ? 'location' : undefined}
          title={node.name}
          className="flex min-w-0 flex-1 items-center gap-2 py-0.5"
        >
          {isActive || isExpanded ? (
            <FolderOpen
              className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-[#BDBDBD]'}`}
              aria-hidden="true"
            />
          ) : (
            <FolderIcon
              className="h-4 w-4 shrink-0 text-[#9A9A9A]"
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
            className="inline-flex items-center justify-center rounded p-1 text-[#9A9A9A] hover:bg-[#333333] hover:text-white"
          >
            <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onRenameFolder(node)}
            aria-label={`${t('documents:actions.rename')}: ${node.name}`}
            title={t('documents:actions.rename')}
            className="inline-flex items-center justify-center rounded p-1 text-[#9A9A9A] hover:bg-[#333333] hover:text-white"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteFolder(node)}
            aria-label={`${t('common:actions.delete')}: ${node.name}`}
            title={t('common:actions.delete')}
            className="inline-flex items-center justify-center rounded p-1 text-[#9A9A9A] hover:bg-[#3B2020] hover:text-[#F87171]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {hasChildren && isExpanded && (
        <ul className="relative mt-0.5 space-y-0.5">
          {node.depth < 5 && (
            <li
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-1 w-px bg-[#595959]"
              style={{ insetInlineStart: node.depth * 12 + 18 }}
            />
          )}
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
  const { displayUsername, profileAvatarPath } = useAuth();
  const { folders, tags } = useLibrary();
  const { isNavigationBlocked, requestNavigation } = useNavigationGuard();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const activeLanguage = getActiveLanguage();

  function handleGuardedLinkClick(
    event: ReactMouseEvent<HTMLAnchorElement>,
    to: string
  ) {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    if (isNavigationBlocked()) {
      event.preventDefault();
      onCloseMobile();
      requestNavigation(() => navigate(to));
      return;
    }
    onCloseMobile();
  }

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

  useEffect(() => {
    const ancestors = getFolderBreadcrumb(folders, activeFolderId).slice(0, -1);
    if (ancestors.length === 0) return;
    setExpandedIds((previous) => {
      if (ancestors.every((folder) => previous.has(folder.id))) return previous;
      return new Set([...previous, ...ancestors.map((folder) => folder.id)]);
    });
  }, [activeFolderId, folders]);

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

  const { render: renderMobileDrawer, closing: mobileDrawerClosing } =
    useExitTransition(mobileOpen, 190);
  const mobileDrawerRef = useRef<HTMLElement>(null);

  useDialogFocus(mobileDrawerRef, {
    open: mobileOpen,
    onClose: onCloseMobile,
  });

  const renderSidebarContent = (showLabels: boolean, isMobile = false) => (
    <div data-scrollbar-surface="dark" className="flex h-full flex-col bg-[#171717] text-[#F2F2F2]">
      {/* Brand header */}
      <div className="relative shrink-0 px-4 pt-5 pb-3">
        {isMobile && mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={t('common:nav.closeMenu')}
            className="absolute top-3 right-3 inline-flex items-center justify-center rounded-lg p-1.5 text-[#BDBDBD] hover:bg-[#292929] hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}

        <Link
          to="/"
          onClick={(event) => handleGuardedLinkClick(event, '/')}
          className="flex flex-col items-center justify-center focus-visible:rounded-xl"
          title={t('common:appName')}
        >
          {showLabels ? (
            <BrandLogo
              variant="full"
              surface="dark"
              className="h-24 w-auto max-w-[168px] object-contain"
              alt={t('common:appName')}
            />
          ) : (
            <BrandLogo
              variant="icon"
              surface="dark"
              className="h-9 w-9 object-contain"
              alt={t('common:appName')}
            />
          )}
        </Link>

        {/* Celestial star divider */}
        {showLabels && (
          <div
            className="mt-3 flex items-center gap-2.5 px-2"
            aria-hidden="true"
          >
            <span className="h-px flex-1 bg-[#2E2E2E]" />
            <span className="text-[11px] leading-none text-[#BDBDBD]">✦</span>
            <span className="h-px flex-1 bg-[#2E2E2E]" />
          </div>
        )}
      </div>

      {/* Scrollable navigation body */}
      <nav
        aria-label={t('common:nav.sidebarAriaLabel')}
        className="lk-scroll flex-1 space-y-6 overflow-y-auto px-3 py-3"
      >
        {/* Core navigation */}
        <ul className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <Link
                  to={item.to}
                  onClick={(event) => handleGuardedLinkClick(event, item.to)}
                  aria-current={item.active ? 'page' : undefined}
                  title={showLabels ? undefined : item.label}
                  aria-label={showLabels ? undefined : item.label}
                  className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-[0.95rem] font-medium transition-colors ${
                    showLabels ? '' : 'justify-center px-0'
                  } ${
                    item.active
                      ? 'bg-[#292929] text-white'
                      : 'text-[#BDBDBD] hover:bg-[#222222] hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 shrink-0 ${
                      item.active ? 'text-white' : 'text-[#9A9A9A]'
                    }`}
                    aria-hidden="true"
                  />
                  {showLabels && (
                    <span className="truncate">{item.label}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Folders tree */}
        {showLabels && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#777777]">
                {t('documents:folders.sectionTitle')}
              </span>
              <button
                type="button"
                onClick={() => onCreateFolder(null)}
                aria-label={t('documents:actions.newFolder')}
                title={t('documents:actions.newFolder')}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#8C8C8C] transition-colors hover:bg-[#292929] hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {folderTree.length === 0 ? (
              <p className="px-3 py-1 text-xs text-[#777777]">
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
                    onSelectFolder={handleGuardedLinkClick}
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
          <div className="space-y-2">
            <div className="flex items-center justify-between px-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#777777]">
                {t('documents:tags.sectionTitle')}
              </span>
              <button
                type="button"
                onClick={onOpenTagManager}
                aria-label={t('documents:actions.manageTags')}
                title={t('documents:actions.manageTags')}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#8C8C8C] transition-colors hover:bg-[#292929] hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {sortedTags.length === 0 ? (
              <p className="px-3 py-1 text-xs text-[#777777]">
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
                      onClick={(event) =>
                        handleGuardedLinkClick(
                          event,
                          `/documents?tag=${encodeURIComponent(tag.id)}`
                        )
                      }
                      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                        isActive
                          ? 'border-[#777777] bg-[#292929] text-white'
                          : 'border-[#2E2E2E] bg-[#1F1F1F] text-[#D4D4D4] hover:border-[#4A4A4A] hover:text-white'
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
          <div className="space-y-1 border-t border-[#292929] pt-3">
            <button
              type="button"
              onClick={() => onCreateFolder(null)}
              title={t('documents:actions.newFolder')}
              aria-label={t('documents:actions.newFolder')}
              className="flex w-full items-center justify-center rounded-full p-2 text-[#9A9A9A] transition-colors hover:bg-[#292929] hover:text-white"
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onOpenTagManager}
              title={t('documents:actions.manageTags')}
              aria-label={t('documents:actions.manageTags')}
              className="flex w-full items-center justify-center rounded-full p-2 text-[#9A9A9A] transition-colors hover:bg-[#292929] hover:text-white"
            >
              <TagIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </nav>

      {/* Subtle celestial footer ornament */}
      {showLabels && (
        <div
          className="pointer-events-none relative h-10 shrink-0 overflow-hidden"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 256 40"
            fill="none"
            className="h-full w-full"
            preserveAspectRatio="none"
          >
            <path
              d="M0 36C48 18 96 28 148 16C192 6 226 14 256 6V40H0V36Z"
              fill="#222222"
              fillOpacity="0.65"
            />
            <path
              d="M178 14L180 19L185 21L180 23L178 28L176 23L171 21L176 19L178 14Z"
              fill="#BDBDBD"
              fillOpacity="0.7"
            />
            <circle cx="212" cy="14" r="1.4" fill="#777777" />
            <circle cx="42" cy="24" r="1.2" fill="#777777" />
          </svg>
        </div>
      )}

      {/* Footer: Settings + User profile */}
      <div className="shrink-0 space-y-1.5 border-t border-[#292929] p-3">
        <Link
          to="/settings"
          onClick={(event) => handleGuardedLinkClick(event, '/settings')}
          title={showLabels ? undefined : t('common:nav.settings')}
          aria-label={showLabels ? undefined : t('common:nav.settings')}
          className={`flex items-center gap-3 rounded-full px-3 py-2 text-sm font-medium transition-colors ${
            showLabels ? '' : 'justify-center px-0'
          } ${
            location.pathname === '/settings'
              ? 'bg-[#292929] text-white'
              : 'text-[#BDBDBD] hover:bg-[#222222] hover:text-white'
          }`}
        >
          <Settings
            className={`h-4 w-4 shrink-0 ${
              location.pathname === '/settings' ? 'text-white' : 'text-[#9A9A9A]'
            }`}
            aria-hidden="true"
          />
          {showLabels && (
            <span className="truncate">{t('common:nav.settings')}</span>
          )}
        </Link>

        {displayUsername && (
          <Link
            to="/settings"
            onClick={(event) => handleGuardedLinkClick(event, '/settings')}
            title={`@${displayUsername}`}
            className={`flex items-center gap-2.5 rounded-full px-2 py-1.5 transition-colors hover:bg-[#222222] ${
              showLabels ? '' : 'justify-center px-0'
            }`}
          >
            <UserAvatar
              avatarPath={profileAvatarPath}
              username={displayUsername}
              size="sm"
              surface="dark"
            />
            {showLabels && (
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-[#E5E5E5]">
                @{displayUsername}
              </span>
            )}
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={`lk-no-print hidden shrink-0 border-r border-[#292929] transition-[width] duration-250 ease-[var(--lk-ease-out)] lg:block ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen h-dvh overflow-hidden">
          {renderSidebarContent(!collapsed)}
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {renderMobileDrawer && (
        <div className="lk-no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            data-closing={mobileDrawerClosing || undefined}
            className="lk-overlay-anim fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            ref={mobileDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('common:nav.sidebarAriaLabel')}
            tabIndex={-1}
            data-closing={mobileDrawerClosing || undefined}
            className="lk-drawer-anim relative z-10 h-full w-72 max-w-[85vw] overflow-hidden border-r border-[#292929] bg-[#171717] shadow-2xl focus:outline-none"
          >
            {renderSidebarContent(true, true)}
          </aside>
        </div>
      )}
    </>
  );
}
