import type { ReaderHost } from '@bible/reader';
import { tauriHostClipboardText, tauriHostPlatform } from '@flighthq/host-tauri';
import { webHostPreferences } from '@flighthq/host-web';
import * as clipboard from '@tauri-apps/plugin-clipboard-manager';
import * as os from '@tauri-apps/plugin-os';

/**
 * The desktop shell. The clipboard and the platform come from Tauri's plugins. Settings stay in
 * the webview's own storage, which Tauri keeps with the app's data, and a desktop has no share
 * sheet, so that control is not shown.
 */
export function createTauriReaderHost(): ReaderHost {
  // The reader uses two capabilities, and each reads one module of the Tauri API. The rest of
  // TauriApi belongs to capabilities this app does not install.
  const tauri = { clipboard, os } as unknown as Parameters<typeof tauriHostClipboardText>[0];
  return {
    preferences: webHostPreferences.local,
    clipboardText: tauriHostClipboardText(tauri),
    shareContent: null,
    platform: tauriHostPlatform(tauri),
  };
}
