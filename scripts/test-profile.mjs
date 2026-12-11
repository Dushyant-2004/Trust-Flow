import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_AVATAR_CHARS,
  validateFreelancerProfile,
} from "../src/lib/freelancer-profile.ts";

const base = {
  username: "  dushy_dev ",
  title: "Full-stack developer",
  skills: ["React", " react ", "Solidity"],
  bio: "I build milestone-based payment products.",
  rateType: "hourly",
  rateAmount: "45.567",
  portfolioUrl: "https://example.com/work",
  githubUrl: "https://github.com/dushy",
  avatarUrl: "",
};

test("normalizes a valid profile", () => {
  const result = validateFreelancerProfile({
    ...base,
    wallet: "0x0000000000000000000000000000000000000001",
    email: "attacker@example.com",
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.username, "dushy_dev");
  assert.deepEqual(result.value.skills, ["React", "Solidity"]);
  assert.equal(result.value.rateAmount, 45.57);
  assert.equal(result.value.portfolioUrl, "https://example.com/work");
  assert.equal(
    "wallet" in result.value || "email" in result.value,
    false,
    "identity fields are never taken from the payload",
  );
});

test("rejects usernames that break the public handle rules", () => {
  for (const username of ["", "ab", "1abc", "has space", "x".repeat(25), "@name"]) {
    const result = validateFreelancerProfile({ ...base, username });
    assert.equal(result.ok, false, username);
    if (!result.ok) assert.ok(result.errors.username);
  }
});

test("requires 1 to 12 unique skills", () => {
  const empty = validateFreelancerProfile({ ...base, skills: [" ", ""] });
  assert.equal(empty.ok, false);

  const many = validateFreelancerProfile({
    ...base,
    skills: Array.from({ length: 13 }, (_, index) => `skill-${index}`),
  });
  assert.equal(many.ok, false);

  const tooLong = validateFreelancerProfile({ ...base, skills: ["x".repeat(31)] });
  assert.equal(tooLong.ok, false);
});

test("only accepts http(s) links and a github.com GitHub URL", () => {
  for (const githubUrl of ["github.com/dushy", "https://gitlab.com/dushy", "javascript:alert(1)"]) {
    const result = validateFreelancerProfile({ ...base, githubUrl });
    assert.equal(result.ok, false, githubUrl);
    if (!result.ok) assert.ok(result.errors.githubUrl);
  }

  const portfolio = validateFreelancerProfile({ ...base, portfolioUrl: "not a url" });
  assert.equal(portfolio.ok, false);

  const optional = validateFreelancerProfile({ ...base, githubUrl: "", portfolioUrl: "" });
  assert.equal(optional.ok, true);
});

test("rejects missing or non-positive rates", () => {
  for (const rateAmount of ["", 0, -5, "abc", 1_000_001]) {
    const result = validateFreelancerProfile({ ...base, rateAmount });
    assert.equal(result.ok, false, String(rateAmount));
    if (!result.ok) assert.ok(result.errors.rateAmount);
  }
});

test("accepts only small base64 images as the photo", () => {
  const png =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  assert.equal(validateFreelancerProfile({ ...base, avatarUrl: png }).ok, true);

  for (const avatarUrl of [
    "data:text/html;base64,PHNjcmlwdD4=",
    "https://example.com/me.png",
    `data:image/png;base64,${"A".repeat(MAX_AVATAR_CHARS)}`,
  ]) {
    const result = validateFreelancerProfile({ ...base, avatarUrl });
    assert.equal(result.ok, false);
    if (!result.ok) assert.ok(result.errors.avatarUrl);
  }
});

test("rejects a short bio and unknown rate type", () => {
  assert.equal(validateFreelancerProfile({ ...base, bio: "hi" }).ok, false);
  assert.equal(validateFreelancerProfile({ ...base, rateType: "weekly" }).ok, false);
});
