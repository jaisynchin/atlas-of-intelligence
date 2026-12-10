import { parseEntryQuery, slugSchema } from '@atlas/shared';
import { HttpError, fail, isOriginAllowed, ok, preflight, withCors } from './http';
import type { EntryRepository } from './repository';
import { utcDay, voterHash, voterKey } from './voter';

export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface RouterDeps {
  readonly repo: EntryRepository;
  readonly allowedOrigins: readonly string[];
  /** Secret used to anonymise voter IPs. Voting is disabled when missing. */
  readonly voteSalt: string | undefined;
  readonly rateLimiter?: RateLimiter;
  readonly now?: () => Date;
}

const STATS_CACHE_SECONDS = 30;
const LIST_CACHE_SECONDS = 15;

type Handler = (request: Request, deps: RouterDeps, params: Record<string, string>) => Promise<Response>;

interface Route {
  readonly method: 'GET' | 'POST';
  readonly pattern: RegExp;
  readonly keys: readonly string[];
  readonly handler: Handler;
}

function requireSlug(params: Record<string, string>): string {
  const parsed = slugSchema.safeParse(params.slug);
  if (!parsed.success) throw new HttpError(400, 'Invalid entry slug');
  return parsed.data;
}

const listEntries: Handler = async (request, { repo }) => {
  const url = new URL(request.url);
  const parsed = parseEntryQuery(Object.fromEntries(url.searchParams));
  if (!parsed.ok) throw new HttpError(400, parsed.error);
  return ok(await repo.list(parsed.query), { cacheSeconds: LIST_CACHE_SECONDS });
};

const getEntry: Handler = async (_request, { repo }, params) => {
  const entry = await repo.findBySlug(requireSlug(params));
  if (!entry) throw new HttpError(404, 'Entry not found');
  return ok(entry);
};

const getStats: Handler = async (_request, { repo }) =>
  ok(await repo.stats(), { cacheSeconds: STATS_CACHE_SECONDS });

const vote: Handler = async (request, deps, params) => {
  const slug = requireSlug(params);
  if (!deps.voteSalt) throw new HttpError(503, 'Voting is not configured on this server');
  if (!request.headers.get('Content-Type')?.includes('application/json')) {
    throw new HttpError(415, 'Content-Type must be application/json');
  }
  const origin = request.headers.get('Origin');
  if (origin && !isOriginAllowed(origin, deps.allowedOrigins)) {
    throw new HttpError(403, 'Origin not allowed');
  }

  const ip = voterKey(request.headers.get('CF-Connecting-IP') ?? 'unknown');
  if (deps.rateLimiter) {
    const { success } = await deps.rateLimiter.limit({ key: `vote:${ip}` });
    if (!success) throw new HttpError(429, 'Too many votes, please slow down');
  }

  const day = utcDay((deps.now ?? (() => new Date()))());
  const hash = await voterHash(ip, deps.voteSalt, day);
  const result = await deps.repo.recordVote(slug, hash, day);
  if (!result) throw new HttpError(404, 'Entry not found');
  return ok(result, { status: result.accepted ? 201 : 200 });
};

const health: Handler = async () => ok({ status: 'ok' });

function route(method: Route['method'], path: string, handler: Handler): Route {
  const keys: string[] = [];
  const source = path.replace(/:([a-z]+)/g, (_, key: string) => {
    keys.push(key);
    return '([^/]+)';
  });
  return { method, pattern: new RegExp(`^${source}/?$`), keys, handler };
}

const ROUTES: readonly Route[] = [
  route('GET', '/api/health', health),
  route('GET', '/api/entries', listEntries),
  route('GET', '/api/entries/:slug', getEntry),
  route('POST', '/api/entries/:slug/vote', vote),
  route('GET', '/api/stats', getStats),
];

function decodeParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new HttpError(400, 'Malformed URL parameter');
  }
}

async function dispatch(request: Request, deps: RouterDeps): Promise<Response> {
  const { pathname } = new URL(request.url);
  const matches = ROUTES.map((r) => ({ r, m: r.pattern.exec(pathname) })).filter((x) => x.m);
  if (matches.length === 0) return fail(404, 'Not found');

  const match = matches.find((x) => x.r.method === request.method);
  if (!match) return fail(405, 'Method not allowed', { Allow: matches.map((x) => x.r.method).join(', ') });

  const params = Object.fromEntries(match.r.keys.map((key, i) => [key, decodeParam(match.m![i + 1] ?? '')]));
  return match.r.handler(request, deps, params);
}

export async function handleRequest(request: Request, deps: RouterDeps): Promise<Response> {
  const origin = request.headers.get('Origin');
  if (request.method === 'OPTIONS') return preflight(origin, deps.allowedOrigins);

  let response: Response;
  try {
    response = await dispatch(request, deps);
  } catch (error) {
    if (error instanceof HttpError) {
      response = fail(error.status, error.message);
    } else {
      console.error('Unhandled API error', {
        method: request.method,
        url: request.url,
        error: error instanceof Error ? error.stack ?? error.message : String(error),
      });
      response = fail(500, 'Something went wrong. Please try again.');
    }
  }
  return withCors(response, origin, deps.allowedOrigins);
}
