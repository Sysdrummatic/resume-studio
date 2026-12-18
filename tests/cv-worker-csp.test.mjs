import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { NextRequest } from "next/server.js";

register("./helpers/ts-extension-resolve.mjs", import.meta.url);
const { proxy } = await import("../proxy.ts");

test("LiveCV explicitly permits same-origin workers while keeping the script nonce", async () => {
  const request = new NextRequest("https://opencivera.example/ada-example/abc123");
  const response = await proxy(request);
  const csp = response.headers.get("content-security-policy");
  assert.match(csp, /script-src [^;]*'nonce-[^']+' 'strict-dynamic'/);
  assert.match(csp, /(?:^|;\s*)worker-src 'self';/);
});
