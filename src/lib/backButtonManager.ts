import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Priority constants (higher closes first on Back press).
 * Same-priority entries close in LIFO order (most recently opened first).
 */
export const BACK_PRIORITY = {
  CONFIRM_DIALOG: 40,
  PAYWALL: 35,
  DRAWER: 30,
  FULL_PAGE: 20,
  PANEL_SUBTAB: 12,
  PANEL_ROOT: 10,
  APP_TAB: 5,
} as const;

type BackHandlerFn = () => boolean | void;

interface BackEntry {
  id: string;
  priority: number;
  seq: number;
  onBack: BackHandlerFn;
}

interface CapacitorPluginHandle {
  remove: () => Promise<void> | void;
}

interface CapacitorAppPlugin {
  addListener: (
    eventName: 'backButton',
    listenerFunc: (data: { canGoBack?: boolean }) => void,
  ) => Promise<CapacitorPluginHandle> | CapacitorPluginHandle;
  exitApp?: () => Promise<void> | void;
}

let nextSeq = 1;
let entries: BackEntry[] = [];
let lastHandledAt = 0;
let lastExitAttemptAt = 0;
let cachedCapApp: CapacitorAppPlugin | null = null;
let capLoadAttempted = false;

const EXIT_WINDOW_MS = 2000;
const DUPLICATE_GUARD_MS = 120;
const HISTORY_GUARD_STATE = { __irondeskBackGuard: true };

/** Register a back handler onto the centralized LIFO stack. Returns cleanup function. */
export function registerBackHandler(
  id: string,
  priority: number,
  onBack: BackHandlerFn,
): () => void {
  const entry: BackEntry = { id, priority, seq: nextSeq++, onBack };
  entries.push(entry);
  return () => {
    entries = entries.filter((e) => e !== entry);
  };
}

/**
 * Dispatch a single Back action following strict priority:
 * 1. Top-most active handler by (priority DESC, seq DESC).
 * 2. If handler explicitly returns `false`, continue searching lower handlers.
 * 3. Returns `true` if a handler consumed the press, `false` if we are at root.
 */
function runBackStack(): boolean {
  const sorted = [...entries].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.seq - a.seq;
  });

  for (const entry of sorted) {
    const result = entry.onBack();
    if (result !== false) {
      return true;
    }
  }
  return false;
}

async function resolveCapacitorApp(): Promise<CapacitorAppPlugin | null> {
  if (cachedCapApp) return cachedCapApp;
  if (typeof window === 'undefined') return null;

  // Prefer globally injected native Capacitor plugin inside Android APK WebView
  const win = window as unknown as {
    Capacitor?: {
      Plugins?: {
        App?: CapacitorAppPlugin;
      };
    };
  };
  if (win.Capacitor?.Plugins?.App?.addListener) {
    cachedCapApp = win.Capacitor.Plugins.App;
    return cachedCapApp;
  }

  // Safe runtime dynamic import fallback (ignored by Vite static analyzer so web preview never fails)
  if (capLoadAttempted) return null;
  capLoadAttempted = true;
  try {
    const modName = '@capacitor/app';
    const mod = (await import(/* @vite-ignore */ modName)) as {
      App?: CapacitorAppPlugin;
    };
    if (mod?.App?.addListener) {
      cachedCapApp = mod.App;
      return cachedCapApp;
    }
  } catch {
    // @capacitor/app is not installed in web preview — run browser popstate mode cleanly
  }
  return null;
}

function isAlreadyGuarded(): boolean {
  try {
    const st = window.history.state as { __irondeskBackGuard?: boolean } | null;
    return Boolean(st && st.__irondeskBackGuard);
  } catch {
    return false;
  }
}

function pushHistoryGuard(): void {
  try {
    window.history.pushState(HISTORY_GUARD_STATE, '');
  } catch {
    // Ignore history API restrictions
  }
}

/**
 * Declarative hook for registering an overlay, modal, full-page view, or tab
 * handler while `active` is true. Always invokes the latest `onBack` callback.
 */
export function useBackHandler(
  active: boolean,
  priority: number,
  onBack: BackHandlerFn,
): void {
  const onBackRef = useRef<BackHandlerFn>(onBack);
  onBackRef.current = onBack;

  const idRef = useRef<string>('');
  if (!idRef.current) {
    idRef.current = `bh-${nextSeq++}`;
  }

  useEffect(() => {
    if (!active) return undefined;
    return registerBackHandler(idRef.current, priority, () => onBackRef.current());
  }, [active, priority]);
}

/**
 * Reusable tab state with a clean navigation history stack bound to the
 * centralized Back button handler.
 */
export function useTabHistory<T extends string>(
  initialTab: T,
  options: {
    active?: boolean;
    priority?: number;
    rootTab?: T;
    onExitRoot?: () => void;
    maxDepth?: number;
  } = {},
) {
  const {
    active = true,
    priority = BACK_PRIORITY.PANEL_SUBTAB,
    rootTab,
    onExitRoot,
    maxDepth = 20,
  } = options;

  const [tab, setTabRaw] = useState<T>(initialTab);
  const historyRef = useRef<T[]>([]);

  const setTab = useCallback(
    (next: T) => {
      setTabRaw((prev) => {
        if (prev === next) return prev;
        const stack = historyRef.current;
        if (stack[stack.length - 1] !== prev) {
          stack.push(prev);
          if (stack.length > maxDepth) {
            stack.shift();
          }
        }
        return next;
      });
    },
    [maxDepth],
  );

  const resetHistory = useCallback((target?: T) => {
    historyRef.current = [];
    if (target !== undefined) setTabRaw(target);
  }, []);

  useBackHandler(active, priority, () => {
    const stack = historyRef.current;
    while (stack.length > 0) {
      const prev = stack.pop()!;
      if (prev !== tab) {
        setTabRaw(prev);
        return true;
      }
    }
    if (rootTab !== undefined && tab !== rootTab) {
      setTabRaw(rootTab);
      return true;
    }
    if (onExitRoot) {
      onExitRoot();
      return true;
    }
    return false;
  });

  return { tab, setTab, setTabDirect: setTabRaw, resetHistory };
}

/**
 * Mount ONCE at the app root. Wires both:
 *  - Capacitor Android Hardware Back Button (`@capacitor/app`)
 *  - Browser / WebView `popstate` back gesture
 * with double-tap-to-exit protection on the root Home / Login screen.
 */
export function useBackButtonBridge(showExitToast: () => void): void {
  const toastRef = useRef(showExitToast);
  toastRef.current = showExitToast;

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    let disposed = false;
    let capHandle: CapacitorPluginHandle | null = null;

    const handleBackPress = (source: 'popstate' | 'capacitor') => {
      const now = Date.now();
      if (now - lastHandledAt < DUPLICATE_GUARD_MS) {
        if (source === 'popstate' && !isAlreadyGuarded()) {
          pushHistoryGuard();
        }
        return;
      }
      lastHandledAt = now;

      const handled = runBackStack();
      if (handled) {
        lastExitAttemptAt = 0;
        if (source === 'popstate' || !isAlreadyGuarded()) {
          pushHistoryGuard();
        }
        return;
      }

      // Root screen reached (Home / Login with no open overlays or history)
      if (now - lastExitAttemptAt <= EXIT_WINDOW_MS) {
        lastExitAttemptAt = 0;
        if (cachedCapApp?.exitApp) {
          void cachedCapApp.exitApp();
        }
        return;
      }

      lastExitAttemptAt = now;
      toastRef.current();
      if (source === 'popstate') {
        pushHistoryGuard();
      }
    };

    // Ensure one guard history entry exists so WebView back gestures fire popstate
    if (!isAlreadyGuarded()) {
      pushHistoryGuard();
    }

    const onPopState = () => {
      handleBackPress('popstate');
    };

    window.addEventListener('popstate', onPopState);

    void resolveCapacitorApp().then((appPlugin) => {
      if (disposed || !appPlugin) return;
      try {
        const maybePromise = appPlugin.addListener('backButton', () => {
          handleBackPress('capacitor');
        });
        if (maybePromise && typeof (maybePromise as Promise<CapacitorPluginHandle>).then === 'function') {
          void (maybePromise as Promise<CapacitorPluginHandle>).then((h) => {
            if (disposed) {
              void h?.remove?.();
            } else {
              capHandle = h;
            }
          });
        } else {
          capHandle = maybePromise as CapacitorPluginHandle;
        }
      } catch {
        // Ignore Capacitor listener errors in non-native environments
      }
    });

    return () => {
      disposed = true;
      window.removeEventListener('popstate', onPopState);
      if (capHandle?.remove) {
        try {
          void capHandle.remove();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);
}
