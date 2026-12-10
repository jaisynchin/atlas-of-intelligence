import { D1EntryRepository } from './d1Repository';
import { parseAllowedOrigins } from './http';
import { handleRequest } from './router';
import type { RateLimiter } from './router';

export interface Env {
  readonly DB: D1Database;
  /** Comma-separated list of origins allowed to call the API, e.g. https://atlas.pages.dev */
  readonly ALLOWED_ORIGINS?: string;
  /** Secret salt for anonymising voters. Set with `wrangler secret put VOTE_SALT`. */
  readonly VOTE_SALT?: string;
  /** Optional Workers Rate Limiting binding. */
  readonly VOTE_RATE_LIMITER?: RateLimiter;
}

export default {
  async fetch(request, env): Promise<Response> {
    return handleRequest(request, {
      repo: new D1EntryRepository(env.DB),
      allowedOrigins: parseAllowedOrigins(env.ALLOWED_ORIGINS),
      voteSalt: env.VOTE_SALT,
      rateLimiter: env.VOTE_RATE_LIMITER,
    });
  },
} satisfies ExportedHandler<Env>;
