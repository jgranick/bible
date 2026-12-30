import type { ReaderHost } from '@bible/reader';
import { webHostClipboard, webHostPlatformGroup, webHostPreferences, webHostShare } from '@flighthq/host-web';

export function createWebReaderHost(): ReaderHost {
  return {
    preferences: webHostPreferences.local,
    clipboardText: webHostClipboard.text,
    shareContent: webHostShare.content,
    platform: webHostPlatformGroup.info,
  };
}
