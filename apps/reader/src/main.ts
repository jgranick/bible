import '@bible/reader/style.css';

import { createFetchDataSource } from '@bible/data';
import { mountReader } from '@bible/reader';
import type { ReaderHost } from '@bible/reader';

/** Set by vite.config.ts: a new value for every build. */
declare const __BUILD_ID__: string;

type HostName = 'capacitor' | 'tauri' | 'web';

/**
 * Which shell this build runs in. The Tauri webview announces itself; a Capacitor build is made
 * with VITE_READER_HOST=capacitor; anything else is the web.
 */
function resolveHostName(): HostName {
  if ('__TAURI_INTERNALS__' in globalThis) return 'tauri';
  return import.meta.env.VITE_READER_HOST === 'capacitor' ? 'capacitor' : 'web';
}

// Each host is its own chunk, so the web build never loads the native shells' code.
async function createReaderHost(name: HostName): Promise<ReaderHost> {
  if (name === 'tauri') return (await import('./hosts/tauri.ts')).createTauriReaderHost();
  if (name === 'capacitor') return (await import('./hosts/capacitor.ts')).createCapacitorReaderHost();
  return (await import('./hosts/web.ts')).createWebReaderHost();
}

/**
 * On the web a service worker keeps what has been read, for reading with no connection. The
 * native shells carry the whole text with them and need none.
 */
async function keepWhatIsRead(): Promise<boolean> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !('caches' in globalThis)) return false;
  try {
    await navigator.serviceWorker.register(new URL('sw.js', document.baseURI));
    return true;
  } catch {
    return false;
  }
}

/**
 * The page, its scripts and the first files of the text are fetched before the worker is
 * there to keep them. Once it is, they are asked for again, which keeps them.
 */
async function keepWhatWasFetchedFirst(): Promise<void> {
  await navigator.serviceWorker.ready;
  const mine = performance
    .getEntriesByType('resource')
    .map((entry) => entry.name)
    .filter((url) => url.startsWith(new URL('.', document.baseURI).href));
  const cache = await caches.open('reader');
  // One at a time, each only once: a file that fails must not undo the rest.
  for (const url of new Set([document.baseURI.split('#')[0] ?? '', ...mine])) {
    if (!(await cache.match(url))) await cache.add(url).catch(() => undefined);
  }
}

const root = document.getElementById('app');
if (root) {
  const name = resolveHostName();
  const host = await createReaderHost(name);
  const keeps = name === 'web' && (await keepWhatIsRead());
  await mountReader(root, host, createFetchDataSource(new URL('data/', document.baseURI).href, __BUILD_ID__, keeps));
  if (keeps) void keepWhatWasFetchedFirst();
}
