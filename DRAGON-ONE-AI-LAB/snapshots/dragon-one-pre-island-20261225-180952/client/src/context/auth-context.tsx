import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { api } from '@/lib/api';
import { isUnauthorizedError } from '@/lib/http';
import { parseStoredSession, serializeStoredSession } from '@/lib/session';
import { clearStoredSession, readStoredSession, writeStoredSession } from '@/lib/session-storage';
import type { Player } from '@/lib/types';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

type AuthContextValue = {
  status: AuthStatus;
  token: string | null;
  player: Player | null;
  signIn: (email: string, senha: string) => Promise<void>;
  signUp: (username: string, email: string, senha: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshPlayer: () => Promise<void>;
  setPlayer: (player: Player) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [token, setToken] = useState<string | null>(null);
  const [player, setPlayerState] = useState<Player | null>(null);
  const tokenRef = useRef<string | null>(null);
  const operationIdRef = useRef(0);
  const storageQueueRef = useRef<Promise<void>>(Promise.resolve());

  const enqueueStorageTask = useCallback((task: () => Promise<void>): Promise<void> => {
    const result = storageQueueRef.current.then(task);
    storageQueueRef.current = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }, []);

  const applySession = useCallback(
    (nextToken: string | null, nextPlayer: Player | null, nextStatus: AuthStatus) => {
      tokenRef.current = nextToken;
      setToken(nextToken);
      setPlayerState(nextPlayer);
      setStatus(nextStatus);
    },
    [],
  );

  const persistSession = useCallback(
    (nextToken: string, nextPlayer: Player) => {
      const serialized = serializeStoredSession({ token: nextToken, player: nextPlayer });
      return enqueueStorageTask(() => writeStoredSession(serialized));
    },
    [enqueueStorageTask],
  );

  const setPlayer = useCallback(
    (nextPlayer: Player) => {
      setPlayerState(nextPlayer);

      const currentToken = tokenRef.current;

      if (currentToken) {
        void persistSession(currentToken, nextPlayer).catch(() => undefined);
      }
    },
    [persistSession],
  );

  useEffect(() => {
    const operationId = operationIdRef.current + 1;
    operationIdRef.current = operationId;

    async function restoreSession() {
      let rawSession: string | null;

      try {
        rawSession = await readStoredSession();
      } catch {
        if (operationIdRef.current === operationId) {
          applySession(null, null, 'unauthenticated');
        }
        return;
      }

      if (operationIdRef.current !== operationId) {
        return;
      }

      const stored = parseStoredSession(rawSession);

      if (!stored) {
        applySession(null, null, 'unauthenticated');
        return;
      }

      tokenRef.current = stored.token;
      setToken(stored.token);
      setPlayerState(stored.player);

      try {
        const response = await api.getMe(stored.token);

        if (operationIdRef.current !== operationId) {
          return;
        }

        setPlayerState(response.jogador);
        setStatus('authenticated');
        void persistSession(stored.token, response.jogador).catch(() => undefined);
      } catch (caught) {
        if (operationIdRef.current !== operationId) {
          return;
        }

        if (isUnauthorizedError(caught)) {
          await enqueueStorageTask(clearStoredSession).catch(() => undefined);

          if (operationIdRef.current !== operationId) {
            return;
          }

          applySession(null, null, 'unauthenticated');
          return;
        }

        setStatus('authenticated');
      }
    }

    void restoreSession();

    return () => {
      if (operationIdRef.current === operationId) {
        operationIdRef.current += 1;
      }
    };
  }, [applySession, enqueueStorageTask, persistSession]);

  const signIn = useCallback(
    async (email: string, senha: string) => {
      const operationId = operationIdRef.current + 1;
      operationIdRef.current = operationId;

      const response = await api.login({ email, senha });

      if (operationIdRef.current !== operationId) {
        return;
      }

      await persistSession(response.token, response.jogador);

      if (operationIdRef.current !== operationId) {
        return;
      }

      applySession(response.token, response.jogador, 'authenticated');
    },
    [applySession, persistSession],
  );

  const signUp = useCallback(
    async (username: string, email: string, senha: string) => {
      const operationId = operationIdRef.current + 1;
      operationIdRef.current = operationId;

      await api.register({ username, email, senha });

      if (operationIdRef.current !== operationId) {
        return;
      }

      const response = await api.login({ email, senha });

      if (operationIdRef.current !== operationId) {
        return;
      }

      await persistSession(response.token, response.jogador);

      if (operationIdRef.current !== operationId) {
        return;
      }

      applySession(response.token, response.jogador, 'authenticated');
    },
    [applySession, persistSession],
  );

  const signOut = useCallback(async () => {
    operationIdRef.current += 1;
    applySession(null, null, 'unauthenticated');
    await enqueueStorageTask(clearStoredSession).catch(() => undefined);
  }, [applySession, enqueueStorageTask]);

  const refreshPlayer = useCallback(async () => {
    const currentToken = tokenRef.current;

    if (!currentToken) {
      return;
    }

    const operationId = operationIdRef.current;
    const response = await api.getMe(currentToken);

    if (operationIdRef.current !== operationId || tokenRef.current !== currentToken) {
      return;
    }

    setPlayerState(response.jogador);
    void persistSession(currentToken, response.jogador).catch(() => undefined);
  }, [persistSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      token,
      player,
      signIn,
      signUp,
      signOut,
      refreshPlayer,
      setPlayer,
    }),
    [player, refreshPlayer, setPlayer, signIn, signOut, signUp, status, token],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth precisa ser usado dentro de AuthProvider.');
  }

  return context;
}
