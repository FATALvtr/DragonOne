import type { Player } from './types.ts';

export type StoredSession = {
  token: string;
  player: Player;
};

export function serializeStoredSession(session: StoredSession): string {
  return JSON.stringify({
    token: session.token,
    player: session.player,
  });
}

export function parseStoredSession(raw: string | null | undefined): StoredSession | null {
  if (!raw) {
    return null;
  }

  try {
    const data = JSON.parse(raw) as unknown;

    if (!data || typeof data !== 'object') {
      return null;
    }

    const candidate = data as { token?: unknown; player?: unknown };

    if (typeof candidate.token !== 'string' || !candidate.token.trim()) {
      return null;
    }

    if (!candidate.player || typeof candidate.player !== 'object') {
      return null;
    }

    const player = candidate.player as Record<string, unknown>;

    if (
      typeof player.id !== 'number' ||
      typeof player.username !== 'string' ||
      typeof player.email !== 'string' ||
      typeof player.level !== 'number' ||
      typeof player.experience !== 'number'
    ) {
      return null;
    }

    return {
      token: candidate.token,
      player: candidate.player as Player,
    };
  } catch {
    return null;
  }
}
