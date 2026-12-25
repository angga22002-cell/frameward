import { INITIAL_CHANNELS } from '../data/channels';
import type { CreatorChannel } from '../types/studio';

const STORAGE_KEY = 'frameward_workspace_v1';

export interface WorkspaceState {
  channels: CreatorChannel[];
  activeChannelId: string;
}

export function loadWorkspace(): WorkspaceState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        channels: INITIAL_CHANNELS,
        activeChannelId: INITIAL_CHANNELS[0].id,
      };
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    if (!Array.isArray(parsed.channels) || parsed.channels.length === 0) {
      return {
        channels: INITIAL_CHANNELS,
        activeChannelId: INITIAL_CHANNELS[0].id,
      };
    }
    const validActive = parsed.channels.some((c) => c.id === parsed.activeChannelId)
      ? (parsed.activeChannelId as string)
      : parsed.channels[0].id;
    return {
      channels: parsed.channels,
      activeChannelId: validActive,
    };
  } catch {
    return {
      channels: INITIAL_CHANNELS,
      activeChannelId: INITIAL_CHANNELS[0].id,
    };
  }
}

export function saveWorkspace(state: WorkspaceState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors silently in restricted browsing modes
  }
}

export function resetWorkspace(): WorkspaceState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  return {
    channels: INITIAL_CHANNELS,
    activeChannelId: INITIAL_CHANNELS[0].id,
  };
}
