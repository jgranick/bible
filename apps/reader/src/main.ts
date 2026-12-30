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

const root = document.getElementById('app');
if (root) {
  const host = await createReaderHost(resolveHostName());
  await mountReader(root, host, createFetchDataSource(new URL('data/', document.baseURI).href, __BUILD_ID__));
}
