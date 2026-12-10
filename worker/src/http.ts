import type { ApiEnvelope } from '@atlas/shared';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const BASE_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

export function ok<T>(data: T, init: { status?: number; cacheSeconds?: number } = {}): Response {
  const body: ApiEnvelope<T> = { success: true, data, error: null };
  const cache = init.cacheSeconds
    ? `public, max-age=${init.cacheSeconds}, s-maxage=${init.cacheSeconds}`
    : 'no-store';
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { ...BASE_HEADERS, 'Cache-Control': cache },
  });
}

export function fail(status: number, message: string, extra: Record<string, string> = {}): Response {
  const body: ApiEnvelope<never> = { success: false, data: null, error: message };
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...BASE_HEADERS, 'Cache-Control': 'no-store', ...extra },
  });
}

export function parseAllowedOrigins(raw: string | undefined): readonly string[] {
  return (raw ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

export function isOriginAllowed(origin: string | null, allowed: readonly string[]): boolean {
  if (!origin) return false;
  return allowed.includes('*') || allowed.includes(origin);
}

/** Returns a copy of the response with CORS headers for an allowed origin. */
export function withCors(response: Response, origin: string | null, allowed: readonly string[]): Response {
  if (!isOriginAllowed(origin, allowed)) return response;
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', origin!);
  headers.set('Vary', 'Origin');
  return new Response(response.body, { status: response.status, headers });
}

export function preflight(origin: string | null, allowed: readonly string[]): Response {
  if (!isOriginAllowed(origin, allowed)) return new Response(null, { status: 403 });
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': origin!,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    },
  });
}
