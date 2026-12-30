import type { ReaderHost } from '@bible/reader';
import { Clipboard } from '@capacitor/clipboard';
import { Share } from '@capacitor/share';
import { capacitorHostClipboardText, capacitorHostPlatform, capacitorHostPreferences, capacitorHostShareContent } from '@flighthq/host-capacitor';
import type { CapacitorApi } from '@flighthq/host-capacitor';

/** The mobile shell: the native clipboard and share sheet, through Capacitor's plugins. */
export function createCapacitorReaderHost(): ReaderHost {
  // As in the Tauri host: only the two plugins the reader's capabilities read are installed.
  const capacitor = { clipboard: Clipboard, share: Share } as unknown as CapacitorApi;
  return {
    preferences: capacitorHostPreferences().local ?? null,
    clipboardText: capacitorHostClipboardText(capacitor),
    shareContent: capacitorHostShareContent(capacitor),
    platform: capacitorHostPlatform().info ?? null,
  };
}
