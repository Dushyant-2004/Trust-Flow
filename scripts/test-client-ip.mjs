import test from "node:test";
import assert from "node:assert/strict";
import {
  UNTRUSTED_CLIENT,
  resolveClientIp,
  trustedProxyHops,
} from "../src/lib/server/client-ip.ts";

const real = "198.51.100.4";

test("no trusted proxy: every spoofed header collapses to one identity", () => {
  const headers = [
    "1.1.1.1",
    "2.2.2.2",
    "8.8.8.8, 9.9.9.9",
    "garbage",
    "",
    null,
    undefined,
  ];
  for (const header of headers) {
    assert.equal(resolveClientIp(header, 0), UNTRUSTED_CLIENT, String(header));
  }

  // Rotating the header never creates a new rate-limit identity.
  const identities = new Set(
    headers.map((header) => resolveClientIp(header, 0)),
  );
  assert.deepEqual([...identities], [UNTRUSTED_CLIENT]);
  assert.equal(UNTRUSTED_CLIENT, "unknown");
});

test("valid one-hop chain is accepted for IPv4 and IPv6", () => {
  assert.equal(resolveClientIp(real, 1), real);
  assert.equal(resolveClientIp("203.0.113.9", 1), "203.0.113.9");
  assert.equal(resolveClientIp("2001:db8::1", 1), "2001:db8::1");
  assert.equal(resolveClientIp("::ffff:198.51.100.4", 1), "::ffff:198.51.100.4");
  // Spaces around a value are OWS, not a separate entry.
  assert.equal(resolveClientIp(`  ${real}  `, 1), real);
});

test("valid two-hop chain uses the address the first proxy appended", () => {
  assert.equal(resolveClientIp(`${real}, 10.0.0.1`, 2), real);
  assert.equal(resolveClientIp(`2001:db8::1, 10.0.0.1`, 2), "2001:db8::1");
  assert.equal(resolveClientIp(`${real}, 2001:db8::2`, 2), real);
});

test("client-controlled prefixes cannot change the selected trusted address", () => {
  // The trusted proxy appends the peer address after any client-supplied prefix.
  assert.equal(resolveClientIp(`1.1.1.1, ${real}`, 1), real);
  assert.equal(resolveClientIp(`8.8.8.8, ${real}`, 1), real);
  assert.equal(resolveClientIp(`garbage, ${real}`, 1), UNTRUSTED_CLIENT);

  // Select the start of the two-hop trusted suffix, not a supplied prefix.
  assert.equal(resolveClientIp(`1.1.1.1, ${real}, 10.0.0.1`, 2), real);

  const rotated = new Set(
    ["1.1.1.1", "8.8.8.8"].map((prefix) =>
      resolveClientIp(`${prefix}, ${real}`, 1),
    ),
  );
  assert.deepEqual([...rotated], [real]);
});

test("missing and blank headers fall back safely", () => {
  for (const header of [null, undefined, "", "   ", "\t", "\n"]) {
    assert.equal(resolveClientIp(header, 1), UNTRUSTED_CLIENT, String(header));
  }
});

test("empty entries invalidate the chain", () => {
  assert.equal(resolveClientIp(`, ${real}`, 2), UNTRUSTED_CLIENT);
  assert.equal(resolveClientIp(`${real}, ,`, 3), UNTRUSTED_CLIENT);
  assert.equal(resolveClientIp(`${real}, , 10.0.0.1`, 3), UNTRUSTED_CLIENT);
  assert.equal(resolveClientIp(`${real},, 10.0.0.1`, 3), UNTRUSTED_CLIENT);
  assert.equal(resolveClientIp(`,`, 1), UNTRUSTED_CLIENT);
});

test("invalid addresses and ports invalidate the chain", () => {
  for (const value of [
    "not-an-ip",
    "999.1.1.1",
    "1.1.1.1.1",
    "1.1.1",
    "1.1.1.1:8080",
    "[2001:db8::1]:443",
    "2001:db8::1%eth0",
  ]) {
    assert.equal(resolveClientIp(value, 1), UNTRUSTED_CLIENT, value);
  }

  assert.equal(resolveClientIp(`${real}, not-an-ip`, 2), UNTRUSTED_CLIENT);
  assert.equal(resolveClientIp(`not-an-ip, ${real}`, 2), UNTRUSTED_CLIENT);
});

test("too-short chains fail and valid longer chains use the trusted suffix", () => {
  assert.equal(resolveClientIp(real, 2), UNTRUSTED_CLIENT);
  assert.equal(resolveClientIp(`${real}, 10.0.0.1`, 3), UNTRUSTED_CLIENT);
  assert.equal(resolveClientIp(`${real}, 10.0.0.1`, 1), "10.0.0.1");
  assert.equal(resolveClientIp(real, 1.5), UNTRUSTED_CLIENT);
  assert.equal(
    resolveClientIp(`${real}, 10.0.0.1, 10.0.0.2, 10.0.0.3`, 2),
    "10.0.0.2",
  );

  // The 10-hop maximum is accepted exactly, and never exceeded.
  const tenHops = [real, ...Array(9).fill("10.0.0.1")].join(", ");
  assert.equal(resolveClientIp(tenHops, 10), real);
  assert.equal(resolveClientIp(tenHops, 11), UNTRUSTED_CLIENT);
});

test("proxy-hop configuration is parsed strictly", () => {
  assert.equal(trustedProxyHops("1"), 1);
  assert.equal(trustedProxyHops("2"), 2);
  assert.equal(trustedProxyHops("10"), 10);

  for (const raw of [
    undefined,
    "",
    " ",
    "\t",
    " 1",
    "1 ",
    "+1",
    "01",
    "010",
    "1e0",
    "1.0",
    "1.5",
    "0",
    "-1",
    "abc",
    "11",
    "99",
    "10.0",
  ]) {
    assert.equal(trustedProxyHops(raw), 0, JSON.stringify(raw));
  }
});

test("existing rate-limit behavior: one client keeps one stable key", () => {
  // Repeated requests from the same trusted client share one counter bucket.
  assert.equal(resolveClientIp(real, 1), resolveClientIp(real, 1));
  assert.equal(
    resolveClientIp(`${real}, 10.0.0.1`, 2),
    resolveClientIp(`${real}, 10.0.0.1`, 2),
  );
  assert.equal(
    resolveClientIp(`1.1.1.1, ${real}`, 1),
    resolveClientIp(`8.8.8.8, ${real}`, 1),
  );

  // Distinct clients stay distinct when a proxy is configured.
  assert.notEqual(resolveClientIp(real, 1), resolveClientIp("203.0.113.9", 1));

  // Default configuration keeps every request in the shared bucket.
  assert.equal(resolveClientIp(real, trustedProxyHops("")), UNTRUSTED_CLIENT);
});
