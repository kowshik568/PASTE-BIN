import type { Request } from 'express';

const SAFE_HOST_PATTERN =
  /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*|\[[0-9a-fA-F:]+\])(?::\d{1,5})?$/;

function sanitizeProtocol(raw: string | undefined, fallback: string): 'http' | 'https' {
  const candidate = raw?.split(',')[0]?.trim().toLowerCase();
  if (candidate === 'https' || candidate === 'http') {
    return candidate;
  }
  return fallback === 'https' ? 'https' : 'http';
}

function sanitizeHost(raw: string | undefined): string | null {
  const candidate = raw?.split(',')[0]?.trim();
  if (!candidate || candidate.length > 255) {
    return null;
  }
  if (!SAFE_HOST_PATTERN.test(candidate)) {
    return null;
  }
  const portMatch = /:(\d+)$/.exec(candidate);
  if (portMatch) {
    const port = Number(portMatch[1]);
    if (port < 1 || port > 65535) {
      return null;
    }
  }
  return candidate;
}

/**
 * Resolves the public origin for generating shareable paste URLs without
 * hardcoding any deployment domain, while validating forwarded protocol/host
 * headers against injection.
 */
export function resolveBaseUrl(req: Request): string {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const forwardedHost = req.headers['x-forwarded-host'];

  const rawProto = Array.isArray(forwardedProto)
    ? forwardedProto[0]
    : forwardedProto;
  const proto = sanitizeProtocol(rawProto, req.protocol || 'http');

  const rawForwardedHost = Array.isArray(forwardedHost)
    ? forwardedHost[0]
    : forwardedHost;
  const host = sanitizeHost(rawForwardedHost) ?? sanitizeHost(req.get('host'));

  if (host) {
    return `${proto}://${host}`;
  }

  if (process.env.APP_URL) {
    try {
      const parsed = new URL(process.env.APP_URL);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Fall through to safe default
    }
  }

  return 'http://localhost:3000';
}

export function buildPasteUrl(baseUrl: string, id: string): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  return `${normalizedBase}/paste/${encodeURIComponent(id)}`;
}
