import type { HostClipboardTextCapability } from '@flighthq/clipboard';
import type { HostPlatformCapability } from '@flighthq/platform';
import type { HostPreferencesCapability } from '@flighthq/preferences/contract';
import type { HostShareContentCapability } from '@flighthq/share/contract';

/**
 * What the reader needs from wherever it runs. Each is a Flight host capability, so the web,
 * the desktop shell and the mobile shell supply the same shape and the reader never asks which
 * one it is in. A capability the host does not have is null, and the control that needs it is
 * not shown.
 */
export interface ReaderHost {
  /** Where settings and the last place read are kept. */
  readonly preferences: Readonly<HostPreferencesCapability> | null;
  readonly clipboardText: Readonly<HostClipboardTextCapability> | null;
  readonly shareContent: Readonly<HostShareContentCapability> | null;
  readonly platform: Readonly<HostPlatformCapability> | null;
}
