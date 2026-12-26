import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

// Run only in a fresh disposable checkout, before the local CLI starts.
// Never send E2E signup email via the project's external SMTP provider.
assert.equal(process.env.NEXT_PUBLIC_APP_ENV, "e2e", "This helper is only for the disposable E2E stack");
const path = "supabase/config.toml";
const source = await readFile(path, "utf8");
const localMail = source.match(/^\[inbucket\][ \t]*\r?\n([\s\S]*?)(?=^\[)/m)?.[1] ?? "";
assert.match(localMail, /^enabled\s*=\s*true\s*$/m, "Local email catcher must be enabled");
const updated = source.replace(
  /^\[auth\.email\.smtp\][ \t]*\r?\n[\s\S]*?(?=^\[)/m,
  "# Custom SMTP omitted by the disposable E2E setup.\n\n"
);
assert.doesNotMatch(updated, /^\[auth\.email\.smtp\]/m, "External SMTP config must not remain");
const emailAuth = updated.match(/^\[auth\.email\][ \t]*\r?\n([\s\S]*?)(?=^\[)/m)?.[1] ?? "";
assert.match(emailAuth, /^enable_confirmations\s*=\s*true\s*$/m, "Keep email confirmation enabled");
if (updated !== source) await writeFile(path, updated);
console.log("Disposable E2E stack: use the CLI local email catcher, no external SMTP.");
