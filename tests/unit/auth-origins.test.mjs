import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("../../scripts/register-ts.cjs");
const { authOrigins } = require("../../src/lib/auth/origins.ts");
test("Vercel trusts the production domain despite stale localhost configuration", () => {
  const result = authOrigins({ VERCEL: "1", APP_URL: "http://localhost:3000", VERCEL_URL: "sunodocs-release-team.vercel.app" });
  assert.equal(result.appUrl, "https://sunodocs.suvamoy.online");
  assert.ok(result.trustedOrigins.includes(result.appUrl));
  assert.ok(result.trustedOrigins.includes("https://sunodocs-release-team.vercel.app"));
  assert.equal(result.secureCookies, true);
  assert.ok(result.trustedOrigins.every(o => o.startsWith("https://")));
});
test("preview origins are exact and untrusted destinations are excluded", () => {
  const result = authOrigins({ VERCEL: "1", VERCEL_URL: "evil.example", VERCEL_BRANCH_URL: "sunodocs-git-main-team.vercel.app" });
  assert.ok(!result.trustedOrigins.includes("https://evil.example"));
  assert.ok(!result.trustedOrigins.includes("https://*.vercel.app"));
  assert.ok(result.trustedOrigins.includes("https://sunodocs-git-main-team.vercel.app"));
});
test("HTTP development and explicit HTTPS configuration remain supported", () => {
  assert.ok(authOrigins({ APP_URL: "http://localhost:3000" }).trustedOrigins.includes("http://127.0.0.1:*"));
  const result = authOrigins({ NODE_ENV: "production", APP_URL: "https://study.example/", TRUSTED_ORIGINS: "https://alias.example/" });
  assert.equal(result.appUrl, "https://study.example");
  assert.ok(result.trustedOrigins.includes("https://alias.example"));
  assert.equal(result.secureCookies, true);
});
