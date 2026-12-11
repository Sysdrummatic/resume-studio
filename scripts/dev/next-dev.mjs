import { spawn } from "node:child_process";
import { createRequire } from "node:module";

// `next dev` appends a managed block to AGENTS.md when it detects an AI agent from these variables.
// Starting it without them keeps the shared, hand-maintained AGENTS.md untouched.
const AGENT_ENV = [
  "AI_AGENT", "ANTIGRAVITY_AGENT", "AUGMENT_AGENT", "CLAUDE_CODE", "CLAUDE_CODE_IS_COWORK", "CLAUDECODE",
  "CODEX_CI", "CODEX_SANDBOX", "CODEX_THREAD_ID", "COPILOT_ALLOW_ALL", "COPILOT_GITHUB_TOKEN", "COPILOT_MODEL",
  "CURSOR_AGENT", "CURSOR_EXTENSION_HOST_ROLE", "CURSOR_TRACE_ID", "GEMINI_CLI", "OPENCODE_CLIENT", "REPL_ID",
];

const env = { ...process.env };
for (const name of AGENT_ENV) delete env[name];

const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(process.execPath, [nextBin, "dev", ...process.argv.slice(2)], { stdio: "inherit", env });
child.on("exit", (code) => process.exit(code ?? 1));
