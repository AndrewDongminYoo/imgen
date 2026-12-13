import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "bun:test";

import { version } from "../package.json";

function runCli(args: string[]) {
  const fixture = mkdtempSync(join(tmpdir(), "imgen-cli-"));
  const callLog = join(fixture, "codex-called");
  const configPath = join(fixture, "imgen", "config.json");
  try {
    writeFileSync(
      join(fixture, "codex"),
      String.raw`#!/bin/sh
: > "$IMGEN_TEST_CALL_LOG"
case "$*" in
  --version) printf 'codex-cli test 1.0.0\n' ;;
  'features list') printf 'image_generation stable true\n' ;;
  *) exit 2 ;;
esac
`,
      { mode: 0o755 },
    );
    const result = spawnSync(process.execPath, [join(import.meta.dir, "index.tsx"), ...args], {
      encoding: "utf8",
      env: {
        ...process.env,
        IMGEN_TEST_CALL_LOG: callLog,
        PATH: fixture,
        XDG_CONFIG_HOME: fixture,
      },
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 2_000,
    });
    expect(result.error).toBeUndefined();
    expect(result.signal).toBeNull();
    return { ...result, codexCalled: existsSync(callLog), configPath };
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
}

test.each(["--help", "-h"])("%s prints root help with closed stdin", (flag) => {
  const { status, stdout, stderr, codexCalled } = runCli([flag]);
  expect(status).toBe(0);
  expect(stdout).toContain("Usage: imgen");
  expect(stdout).toContain("imgen doctor --help");
  expect(stdout).toContain("imgen --version");
  expect(stdout).not.toContain("\u001b");
  expect(stderr).toBe("");
  expect(codexCalled).toBe(false);
});

test.each(["--help", "-h"])("doctor %s prints help without running diagnostics", (flag) => {
  const { status, stdout, stderr, codexCalled } = runCli(["doctor", flag]);
  expect(status).toBe(0);
  expect(stdout).toContain("Usage: imgen doctor");
  expect(stdout).toContain("imgen doctor --json");
  expect(stdout).not.toContain("\u001b");
  expect(stderr).toBe("");
  expect(codexCalled).toBe(false);
});

test("bare invocation guides non-interactive users on stderr", () => {
  const { status, stdout, stderr, codexCalled } = runCli([]);
  expect(status).toBe(1);
  expect(stdout).toBe("");
  expect(stderr).toContain("interactive terminal");
  expect(stderr).toContain("imgen --help");
  expect(stderr).not.toContain("\u001b");
  expect(codexCalled).toBe(false);
});

test("--version prints the package version with closed stdin", () => {
  const { status, stdout, stderr, codexCalled } = runCli(["--version"]);
  expect(status).toBe(0);
  expect(stdout).toBe(`imgen ${version}\n`);
  expect(stderr).toBe("");
  expect(codexCalled).toBe(false);
});

test("doctor --json reports diagnostics with closed stdin", () => {
  const { status, stdout, stderr, codexCalled, configPath } = runCli(["doctor", "--json"]);
  expect(status).toBe(0);
  expect(JSON.parse(stdout)).toEqual({
    ok: true,
    checks: [
      { name: "Codex CLI", ok: true, detail: "codex-cli test 1.0.0" },
      { name: "image_generation", ok: true, detail: "stable" },
      { name: "Config path", ok: true, detail: configPath },
    ],
  });
  expect(stderr).toBe("");
  expect(codexCalled).toBe(true);
});
