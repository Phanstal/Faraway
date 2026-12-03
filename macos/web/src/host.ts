import type { Surface } from './surface';

export type SessionState = 'idle' | 'running' | 'paused' | 'resting';
export type View = 'timer' | 'statistics' | 'settings';

export type HostCommand =
  | 'startPause'
  | 'restPreview'
  | 'timer'
  | 'statistics'
  | 'settings'
  | 'toggleLaunchAtLogin'
  | 'windowShown'
  | 'windowHidden';

export type HostMessage =
  | { type: 'state'; session: SessionState; view: View }
  | { type: 'height'; height: number; width: number }
  | { type: 'launchAtLogin'; enabled: boolean }
  | { type: 'windowVisibility'; open: boolean }
  | { type: 'reveal'; surface: Surface };

declare global {
  interface Window {
    __farawayConfig?: { launchAtLogin?: boolean };
    __faraway?: {
      setSurface: (surface: Surface) => void;
      action: (command: HostCommand) => void;
    };
    webkit?: {
      messageHandlers?: {
        faraway?: { postMessage: (message: HostMessage) => void };
      };
    };
  }
}

export function postToHost(message: HostMessage) {
  window.webkit?.messageHandlers?.faraway?.postMessage(message);
}

export {};
