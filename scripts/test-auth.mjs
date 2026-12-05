import test from "node:test";
import assert from "node:assert/strict";
import {
  hashOtpCode,
  isEmail,
  normalizeEmail,
} from "../src/lib/server/otp-code.ts";

// Long enough for the strength check; set before any hash call.
process.env.AUTH_SECRET = "test-secret-".padEnd(48, "x");

test("accepts normal addresses and rejects junk", () => {
  assert.equal(isEmail("user@example.com"), true);
  assert.equal(isEmail(" user+tag@sub.example.co "), true);
  assert.equal(isEmail("no-at-sign"), false);
  assert.equal(isEmail("a@b"), false);
  assert.equal(isEmail(""), false);
  assert.equal(isEmail(undefined), false);
});

test("normalizes case and surrounding spaces", () => {
  assert.equal(normalizeEmail("  User@Example.COM "), "user@example.com");
});

test("a code only matches the same email, salt and code", () => {
  const hash = hashOtpCode("user@example.com", "salt-a", "123456");
  assert.equal(hash, hashOtpCode("USER@example.com", "salt-a", "123456"));
  assert.notEqual(hash, hashOtpCode("user@example.com", "salt-b", "123456"));
  assert.notEqual(hash, hashOtpCode("user@example.com", "salt-a", "123457"));
  assert.notEqual(hash, hashOtpCode("other@example.com", "salt-a", "123456"));
});

test("refuses to hash without a strong server secret", () => {
  const saved = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = "short";
  assert.throws(() => hashOtpCode("user@example.com", "salt", "123456"));
  process.env.AUTH_SECRET = saved;
});
