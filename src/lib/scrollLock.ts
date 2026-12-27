import { useEffect } from 'react';

const activeLocks = new Set<symbol>();
let savedBodyOverflow = '';
let savedHtmlOverflow = '';

/**
 * Ref-counted scroll lock manager so nested overlays (FullPageProfile + Drawer + ConfirmDelete + Paywall)
 * can open and close in ANY order without ever leaving document scrolling stuck on `overflow: hidden`.
 */
export function acquireScrollLock(): () => void {
  if (typeof document === 'undefined') return () => {};

  const token = Symbol('scroll-lock');
  if (activeLocks.size === 0) {
    savedBodyOverflow = document.body.style.overflow;
    savedHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
  }
  activeLocks.add(token);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLocks.delete(token);
    if (activeLocks.size === 0) {
      document.body.style.overflow = savedBodyOverflow === 'hidden' ? '' : savedBodyOverflow;
      document.documentElement.style.overflow =
        savedHtmlOverflow === 'hidden' ? '' : savedHtmlOverflow;
      savedBodyOverflow = '';
      savedHtmlOverflow = '';
    }
  };
}

/** Safety helper to ensure scrolling is unlocked whenever zero overlays are active. */
export function ensureScrollUnlockedIfIdle(): void {
  if (typeof document === 'undefined') return;
  if (activeLocks.size === 0) {
    if (document.body.style.overflow === 'hidden') {
      document.body.style.overflow = '';
    }
    if (document.documentElement.style.overflow === 'hidden') {
      document.documentElement.style.overflow = '';
    }
  }
}

export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) {
      ensureScrollUnlockedIfIdle();
      return;
    }
    const release = acquireScrollLock();
    return () => {
      release();
    };
  }, [active]);
}
