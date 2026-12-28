import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("../../scripts/register-ts.cjs");
const { NextRequest } = require("next/server");
const { proxy, config } = require("../../src/proxy.ts");
test("expired and legacy cookies cannot redirect the login form to the dashboard", () => {
  for (const name of ["better-auth.session_token", "__Secure-better-auth.session_token"]) {
    for (const path of ["/login?next=%2Fdashboard", "/register"]) {
      const response = proxy(new NextRequest(`https://sunodocs.suvamoy.online${path}`, { headers: { cookie: `${name}=expired` } }));
      assert.equal(response.headers.get("location"), null);
    }
  }
  assert.deepEqual(config.matcher, ["/dashboard/:path*"]);
});
test("the optimistic dashboard guard still redirects visitors without cookies to login", () => {
  const response = proxy(new NextRequest("https://sunodocs.suvamoy.online/dashboard/library?view=recent"));
  const target = new URL(response.headers.get("location"));
  assert.equal(target.pathname, "/login");
  assert.equal(target.searchParams.get("next"), "/dashboard/library?view=recent");
});
test("cookies only pass the optimistic gate; server components still validate sessions", () => {
  const response = proxy(new NextRequest("https://sunodocs.suvamoy.online/dashboard", { headers: { cookie: "better-auth.session_token=expired" } }));
  assert.equal(response.headers.get("location"), null);
});
