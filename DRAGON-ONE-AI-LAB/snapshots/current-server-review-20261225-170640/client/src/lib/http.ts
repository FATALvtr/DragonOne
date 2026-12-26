import { SessionStorageError } from './session-storage-error.ts';
import { OfflineQueuedError } from './offline-queued-error.ts';

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export type HttpRequest = {
  method?: HttpMethod;
  body?: unknown;
  token?: string | null;
  idempotencyKey?: string;
};

export type HttpResponseLike = {
  ok: boolean;
  status: number;
  text(): Promise<string>;
};

export type FetchLike = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body?: string;
  },
) => Promise<HttpResponseLike>;

export class ApiError extends Error {
  readonly status: number;
  readonly payload: unknown;

  constructor(message: string, status: number, payload: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

export const NETWORK_ERROR_MESSAGE =
  'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';

export const INVALID_RESPONSE_MESSAGE = 'O servidor retornou uma resposta inválida.';

export function getPayloadMessage(payload: unknown): string | null {
  if (payload && typeof payload === 'object' && 'mensagem' in payload) {
    const message = (payload as { mensagem?: unknown }).mensagem;
    if (typeof message === 'string' && message.trim()) {
      return message;
    }
  }

  return null;
}

export function getRequestErrorMessage(
  error: unknown,
  fallback = 'Não foi possível concluir a operação.',
): string {
  if (error instanceof ApiError || error instanceof SessionStorageError || error instanceof OfflineQueuedError) {
    return error.message;
  }

  return fallback;
}

export function isUnauthorizedError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

export async function requestJson<T>(
  fetchImpl: FetchLike,
  url: string,
  request: HttpRequest = {},
): Promise<T> {
  const method = request.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };

  if (request.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (request.token) {
    headers.Authorization = `Bearer ${request.token}`;
  }
  if (request.idempotencyKey) {
    headers['Idempotency-Key'] = request.idempotencyKey;
  }

  let response: HttpResponseLike;

  try {
    response = await fetchImpl(url, {
      method,
      headers,
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
    });
  } catch {
    throw new ApiError(NETWORK_ERROR_MESSAGE, 0, null);
  }

  let rawBody: string;

  try {
    rawBody = await response.text();
  } catch {
    throw new ApiError(NETWORK_ERROR_MESSAGE, response.status, null);
  }

  let payload: unknown = null;
  const trimmedBody = rawBody.trim();

  if (trimmedBody) {
    try {
      payload = JSON.parse(trimmedBody) as unknown;
    } catch {
      if (response.ok) {
        throw new ApiError(INVALID_RESPONSE_MESSAGE, response.status, null);
      }
      payload = null;
    }
  }

  if (!response.ok) {
    const message =
      getPayloadMessage(payload) ?? `Erro inesperado do servidor (HTTP ${response.status}).`;
    throw new ApiError(message, response.status, payload);
  }

  return payload as T;
}
