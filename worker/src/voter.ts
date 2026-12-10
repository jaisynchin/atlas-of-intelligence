/**
 * Derives an anonymous, per-day voter identifier. The raw IP is never stored:
 * only a salted SHA-256 digest that changes every day.
 */
export async function voterHash(ip: string, salt: string, day: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${day}:${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Groups addresses so one household cannot multiply its votes: IPv4 is used as-is,
 * IPv6 is reduced to its /64 prefix (a single end-user allocation).
 */
export function voterKey(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head = '', tail = ''] = ip.toLowerCase().split('::');
  const headParts = head ? head.split(':') : [];
  const tailParts = tail ? tail.split(':') : [];
  const missing = Math.max(0, 8 - headParts.length - tailParts.length);
  const full = ip.includes('::') ? [...headParts, ...Array<string>(missing).fill('0'), ...tailParts] : headParts;
  return `${full.slice(0, 4).map((h) => h.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}
