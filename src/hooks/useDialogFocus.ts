// Author: EuMuno (@eumuno)

import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(', ');

// Track open dialogs in LIFO order so nested dialogs (e.g. ConfirmDialog over a modal)
// handle Tab trapping and Escape cleanly without interfering with each other.
const activeDialogStack: symbol[] = [];

function isElementVisible(el: HTMLElement): boolean {
  if (el.hidden) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return el.offsetParent !== null || style.position === 'fixed';
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  );
  return candidates.filter(
    (el) =>
      !el.hasAttribute('disabled') &&
      el.getAttribute('aria-disabled') !== 'true' &&
      isElementVisible(el)
  );
}

export interface UseDialogFocusOptions {
  open: boolean;
  onClose?: () => void;
  closeOnEscape?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * Unified accessible focus management for modals and mobile drawers:
 * - Saves the triggering element and restores focus on close
 * - Moves initial focus inside the dialog on open
 * - Traps Tab / Shift+Tab within the topmost open dialog
 * - Handles Escape dismissal when allowed
 */
export function useDialogFocus(
  containerRef: RefObject<HTMLElement | null>,
  {
    open,
    onClose,
    closeOnEscape = true,
    initialFocusRef,
  }: UseDialogFocusOptions
): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const closeOnEscapeRef = useRef(closeOnEscape);
  closeOnEscapeRef.current = closeOnEscape;

  const previousFocusRef = useRef<HTMLElement | null>(null);
  const dialogIdRef = useRef<symbol | null>(null);

  useEffect(() => {
    if (!open) return;

    const dialogId = Symbol('dialog');
    dialogIdRef.current = dialogId;
    activeDialogStack.push(dialogId);

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const focusFrame = window.requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;

      // Keep focus if it is already inside the dialog (e.g. autoFocus worked)
      if (
        document.activeElement instanceof HTMLElement &&
        container.contains(document.activeElement)
      ) {
        return;
      }

      const preferred =
        initialFocusRef?.current ??
        container.querySelector<HTMLElement>('[autofocus]') ??
        getFocusableElements(container)[0] ??
        container;

      if (preferred === container && !container.hasAttribute('tabindex')) {
        container.setAttribute('tabindex', '-1');
      }

      preferred.focus({ preventScroll: true });
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (activeDialogStack[activeDialogStack.length - 1] !== dialogId) {
        return;
      }

      if (event.key === 'Escape') {
        if (closeOnEscapeRef.current && onCloseRef.current) {
          event.preventDefault();
          event.stopPropagation();
          onCloseRef.current();
        }
        return;
      }

      if (event.key !== 'Tab') return;

      const container = containerRef.current;
      if (!container) return;

      const focusables = getFocusableElements(container);
      if (focusables.length === 0) {
        event.preventDefault();
        if (!container.hasAttribute('tabindex')) {
          container.setAttribute('tabindex', '-1');
        }
        container.focus({ preventScroll: true });
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (!active || !container.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }

      if (event.shiftKey && (active === first || active === container)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', handleKeyDown, true);

      const index = activeDialogStack.lastIndexOf(dialogId);
      if (index !== -1) {
        activeDialogStack.splice(index, 1);
      }

      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        window.requestAnimationFrame(() => {
          if (prev.isConnected) {
            prev.focus({ preventScroll: true });
          }
        });
      }
    };
  }, [open, containerRef, initialFocusRef]);
}
