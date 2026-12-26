const DEFAULT_API_PORT = 3000;

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0']);

const TUNNEL_HOST_SUFFIXES = [
  '.exp.direct',
  '.ngrok.io',
  '.ngrok-free.app',
  '.ngrok.app',
  '.trycloudflare.com',
  '.loca.lt',
];

export type ResolveApiBaseUrlInput = {
  envUrl?: string | null;
  platform: string;
  hostUri?: string | null;
};

function normalizeConfiguredUrl(envUrl?: string | null): string | null {
  if (typeof envUrl !== 'string') {
    return null;
  }

  const trimmed = envUrl.trim();

  if (!trimmed) {
    return null;
  }

  return trimmed.replace(/\/+$/, '');
}

function parseHostUri(hostUri?: string | null): string | null {
  if (typeof hostUri !== 'string') {
    return null;
  }

  let value = hostUri.trim();

  if (!value) {
    return null;
  }

  const schemeIndex = value.indexOf('://');

  if (schemeIndex >= 0) {
    value = value.slice(schemeIndex + 3);
  }

  const pathIndex = value.search(/[/?#]/);

  if (pathIndex >= 0) {
    value = value.slice(0, pathIndex);
  }

  const credentialsIndex = value.lastIndexOf('@');

  if (credentialsIndex >= 0) {
    value = value.slice(credentialsIndex + 1);
  }

  if (!value) {
    return null;
  }

  let hostname: string;

  if (value.startsWith('[')) {
    const closingIndex = value.indexOf(']');

    if (closingIndex <= 1) {
      return null;
    }

    hostname = value.slice(1, closingIndex);

    if (!hostname.includes(':') || !/^[0-9a-f:.]+$/i.test(hostname)) {
      return null;
    }
  } else if ((value.match(/:/g) ?? []).length > 1) {
    hostname = value;
  } else {
    const portIndex = value.indexOf(':');
    hostname = portIndex >= 0 ? value.slice(0, portIndex) : value;
  }

  const normalized = hostname.trim().toLowerCase();

  if (!normalized) {
    return null;
  }

  if (normalized.includes(':')) {
    return /^[0-9a-f:.]+$/.test(normalized) ? normalized : null;
  }

  return /^[a-z0-9._-]+$/.test(normalized) ? normalized : null;
}

function isTunnelHost(hostname: string): boolean {
  return TUNNEL_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix));
}

function formatHostForUrl(hostname: string): string {
  return hostname.includes(':') ? `[${hostname}]` : hostname;
}

function buildDefaultUrl(hostname: string): string {
  return `http://${formatHostForUrl(hostname)}:${DEFAULT_API_PORT}/api`;
}

export function resolveApiBaseUrl({
  envUrl,
  platform,
  hostUri,
}: ResolveApiBaseUrlInput): string {
  const configuredUrl = normalizeConfiguredUrl(envUrl);

  if (configuredUrl) {
    return configuredUrl;
  }

  const parsedHostname = parseHostUri(hostUri);
  const usableHostname =
    parsedHostname && !isTunnelHost(parsedHostname) ? parsedHostname : null;

  if (usableHostname && !LOOPBACK_HOSTS.has(usableHostname)) {
    return buildDefaultUrl(usableHostname);
  }

  if (platform === 'android') {
    return buildDefaultUrl('10.0.2.2');
  }

  return buildDefaultUrl('localhost');
}
