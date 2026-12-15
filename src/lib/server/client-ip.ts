import { isIP } from "node:net";

/**
 * Client identity for rate limiting only — never for authorization.
 *
 * A Web `Request` carries no socket peer, so the only possible source of a
 * client address is a header, and headers are client-controlled unless the
 * deployment's proxy rewrites them. The app cannot verify that by itself.
 * Nothing in this repository configures such a proxy, so by default no header
 * is trusted and every request shares one bucket (stricter, but not bypassable
 * by rotating headers).
 *
 * `TRUSTFLOW_TRUSTED_PROXY_HOPS` opts in and must equal the number of proxies
 * in front of the app that append the peer address to `X-Forwarded-For`.
 * Configure it only after verifying that the live deployment uses this exact
 * append behavior and the app cannot be reached around those proxies. The app
 * cannot independently verify proxy authenticity; a client can forge the
 * selected address if those deployment assumptions are false.
 */
export const UNTRUSTED_CLIENT = "unknown";

const MAX_HOPS = 10;
const HOP_COUNT = /^(?:[1-9]|10)$/;

/**
 * Strict `TRUSTFLOW_TRUSTED_PROXY_HOPS` parser: only the literal integers
 * "1".."10" are accepted. Anything else — empty, whitespace, `+1`, `01`,
 * `1e0`, decimals, negatives, words, out-of-range — means "trust nothing".
 */
export function trustedProxyHops(
  raw: string | undefined = process.env.TRUSTFLOW_TRUSTED_PROXY_HOPS,
): number {
  return raw !== undefined && HOP_COUNT.test(raw) ? Number(raw) : 0;
}

/**
 * Picks the address at the start of the trusted suffix. Each trusted proxy
 * appends one peer address, so client-supplied prefixes do not affect which
 * address is selected from the right.
 *
 * All entries must be bare IPv4/IPv6 addresses. Missing headers, empty entries,
 * ports, malformed values and chains shorter than the configured hop count
 * collapse to `UNTRUSTED_CLIENT`.
 */
export function resolveClientIp(
  forwardedFor: string | null | undefined,
  hops: number = trustedProxyHops(),
): string {
  if (!Number.isInteger(hops) || hops < 1 || hops > MAX_HOPS || !forwardedFor) {
    return UNTRUSTED_CLIENT;
  }

  const entries = forwardedFor.split(",").map((entry) => entry.trim());
  if (entries.length < hops) return UNTRUSTED_CLIENT;
  // Bare addresses only: `isIP` also accepts zone ids like `fe80::1%eth0`,
  // which a trusted proxy never writes.
  if (
    !entries.every((entry) => !entry.includes("%") && isIP(entry) !== 0)
  ) {
    return UNTRUSTED_CLIENT;
  }

  // Skip any untrusted prefix and select the value immediately before the
  // configured trusted proxies' appended peer addresses.
  return entries[entries.length - hops];
}
