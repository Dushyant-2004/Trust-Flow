import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_COMPANY_LENGTH,
  MAX_FULL_NAME_LENGTH,
  MAX_INDUSTRY_LENGTH,
  MAX_LOCATION_LENGTH,
  clientProfileHref,
  validateClientProfile,
} from "../src/lib/client-profile.ts";
import { MAX_AVATAR_CHARS } from "../src/lib/freelancer-profile.ts";

const base = {
  fullName: "  Avery   Shah ",
  username: "  avery_shah ",
  title: "Founder, product studio",
  bio: "I build milestone-based payment products with small teams.",
  company: "Northwind Labs",
  industry: "Fintech",
  location: "Bengaluru, India",
  websiteUrl: "https://example.com",
  linkedinUrl: "https://linkedin.com/in/avery",
  avatarUrl: "",
};

test("normalizes a valid client profile", () => {
  const result = validateClientProfile({
    ...base,
    email: "attacker@example.com",
    wallet: "0x0000000000000000000000000000000000000001",
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.fullName, "Avery Shah");
  assert.equal(result.value.username, "avery_shah");
  assert.equal(result.value.company, "Northwind Labs");
  assert.equal(result.value.websiteUrl, "https://example.com/");
  assert.equal(
    "email" in result.value || "wallet" in result.value,
    false,
    "identity fields are never taken from the payload",
  );
});

test("requires a full name, title and a real bio", () => {
  for (const fullName of ["", " A ", "x".repeat(MAX_FULL_NAME_LENGTH + 1)]) {
    assert.equal(
      validateClientProfile({ ...base, fullName }).ok,
      false,
      `name: ${fullName}`,
    );
  }
  for (const title of ["", "x"]) {
    assert.equal(validateClientProfile({ ...base, title }).ok, false, title);
  }
  assert.equal(validateClientProfile({ ...base, bio: "hi" }).ok, false);
  assert.equal(
    validateClientProfile({ ...base, bio: "x".repeat(501) }).ok,
    false,
  );
});

test("rejects usernames that break the public handle rules", () => {
  for (const username of ["", "ab", "1abc", "has space", "x".repeat(25), "@name"]) {
    const result = validateClientProfile({ ...base, username });
    assert.equal(result.ok, false, username);
    if (!result.ok) assert.ok(result.errors.username);
  }
});

test("keeps optional fields blank without failing", () => {
  const result = validateClientProfile({
    ...base,
    company: "",
    industry: "",
    location: "",
    websiteUrl: "",
    linkedinUrl: "",
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.company, "");
  assert.equal(result.value.linkedinUrl, "");
});

test("omitted optional fields stay undefined so an update cannot clear them", () => {
  const result = validateClientProfile({
    fullName: base.fullName,
    username: base.username,
    title: base.title,
    bio: base.bio,
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.company, undefined);
  assert.equal(result.value.avatarUrl, undefined);
  assert.equal(result.value.linkedinUrl, undefined);
});

test("validates optional text lengths", () => {
  for (const [field, max] of [
    ["company", MAX_COMPANY_LENGTH],
    ["industry", MAX_INDUSTRY_LENGTH],
    ["location", MAX_LOCATION_LENGTH],
  ]) {
    assert.equal(
      validateClientProfile({ ...base, [field]: "x".repeat(max + 1) }).ok,
      false,
      field,
    );
    assert.equal(
      validateClientProfile({ ...base, [field]: "x".repeat(max) }).ok,
      true,
      `${field} at the limit`,
    );
  }
});

test("only accepts http(s) links and linkedin.com for LinkedIn", () => {
  for (const websiteUrl of ["example.com", "javascript:alert(1)", "not a url"]) {
    const result = validateClientProfile({ ...base, websiteUrl });
    assert.equal(result.ok, false, websiteUrl);
    if (!result.ok) assert.ok(result.errors.websiteUrl);
  }
  for (const linkedinUrl of [
    "https://example.com/in/avery",
    "https://linkedin.com.evil.test/in/avery",
    "linkedin.com/in/avery",
  ]) {
    const result = validateClientProfile({ ...base, linkedinUrl });
    assert.equal(result.ok, false, linkedinUrl);
    if (!result.ok) assert.ok(result.errors.linkedinUrl);
  }
  assert.equal(
    validateClientProfile({ ...base, linkedinUrl: "https://www.linkedin.com/in/avery" })
      .ok,
    true,
  );
});

test("accepts only small base64 images as the photo", () => {
  const png =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  assert.equal(validateClientProfile({ ...base, avatarUrl: png }).ok, true);

  for (const avatarUrl of [
    "data:text/html;base64,PHNjcmlwdD4=",
    "https://example.com/me.png",
    `data:image/png;base64,${"A".repeat(MAX_AVATAR_CHARS)}`,
  ]) {
    const result = validateClientProfile({ ...base, avatarUrl });
    assert.equal(result.ok, false);
    if (!result.ok) assert.ok(result.errors.avatarUrl);
  }

  const cleared = validateClientProfile({ ...base, avatarUrl: "" });
  assert.equal(cleared.ok, true);
  if (cleared.ok) assert.equal(cleared.value.avatarUrl, "");
});

test("builds public profile links", () => {
  assert.equal(clientProfileHref("Avery Shah"), "/clients/Avery%20Shah");
  assert.equal(clientProfileHref("avery_shah"), "/clients/avery_shah");
});
