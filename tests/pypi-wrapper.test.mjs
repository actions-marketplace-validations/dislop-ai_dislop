import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PYPI_DIR = path.join(ROOT, "packaging", "pypi");
const PYPI_SRC = path.join(PYPI_DIR, "src");
const PKG_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;

function resolvePython() {
  for (const bin of ["python3", "python"]) {
    const res = spawnSync(bin, ["-c", "import sys; print(sys.executable)"], { encoding: "utf8" });
    if (res.status === 0 && res.stdout.trim()) return res.stdout.trim();
  }
  return null;
}

const PYTHON = resolvePython();

function makeExecutable(filePath, content) {
  fs.writeFileSync(filePath, content, { mode: 0o755 });
  fs.chmodSync(filePath, 0o755);
}

function runLauncher(args, { env = {}, input = undefined, moduleCode = null } = {}) {
  assert.ok(PYTHON, "python3 must be available to test the PyPI wrapper");
  const fullEnv = {
    ...process.env,
    PYTHONPATH: PYPI_SRC,
    ...env,
  };
  delete fullEnv.DISLOP_PYPI_LAUNCHER_ACTIVE;
  if ("DISLOP_PYPI_LAUNCHER_ACTIVE" in env) {
    fullEnv.DISLOP_PYPI_LAUNCHER_ACTIVE = env.DISLOP_PYPI_LAUNCHER_ACTIVE;
  }
  const pyArgs = moduleCode ? ["-c", moduleCode, ...args] : ["-m", "dislop", ...args];
  return spawnSync(PYTHON, pyArgs, {
    encoding: "utf8",
    env: fullEnv,
    input,
  });
}

test("PyPI packaging manifests stay version-locked to package.json and wired into release.yml", () => {
  const pyproject = fs.readFileSync(path.join(PYPI_DIR, "pyproject.toml"), "utf8");
  const initPy = fs.readFileSync(path.join(PYPI_SRC, "dislop", "__init__.py"), "utf8");
  const releaseYml = fs.readFileSync(path.join(ROOT, ".github", "workflows", "release.yml"), "utf8");

  const tomlVersion = (pyproject.match(/^version\s*=\s*"([^"]+)"/m) || [])[1];
  const pyVersion = (initPy.match(/^__version__\s*=\s*"([^"]+)"/m) || [])[1];

  assert.equal(tomlVersion, PKG_VERSION, "packaging/pypi/pyproject.toml must match package.json");
  assert.equal(pyVersion, PKG_VERSION, "packaging/pypi/src/dislop/__init__.py must match package.json");
  assert.match(pyproject, /dislop\s*=\s*"dislop\.cli:main"/);
  assert.match(pyproject, /dislop-mcp\s*=\s*"dislop\.cli:main_mcp"/);
  assert.match(pyproject, /license-files\s*=\s*\["LICENSE"\]/);
  assert.match(pyproject, /"LICENSE"/);
  assert.equal(
    fs.readFileSync(path.join(PYPI_DIR, "LICENSE"), "utf8"),
    fs.readFileSync(path.join(ROOT, "LICENSE"), "utf8"),
    "packaging/pypi/LICENSE must match root Apache-2.0 LICENSE",
  );

  assert.match(releaseYml, /packaging\/pypi\/pyproject\.toml/);
  assert.match(releaseYml, /packaging\/pypi\/src\/dislop\/__init__\.py/);
  assert.match(releaseYml, /publish-pypi:/);
  assert.match(releaseYml, /needs:\s*\[verify-and-github-release,\s*publish-npm\]/);
  assert.match(releaseYml, /name:\s*pypi/);
  assert.match(releaseYml, /id-token:\s*write/);
  assert.match(releaseYml, /pypa\/gh-action-pypi-publish@release\/v1/);
  assert.match(releaseYml, /skip-existing:\s*true/);
  assert.equal(releaseYml.includes("pypi-check"), false, "publish-pypi must rely on skip-existing rather than coarse HTTP 200 pre-check");
});

test("packaging/pypi/README.md passes dislop check --no-llm --fail-on warning with 0/0", () => {
  const readmePath = path.join(PYPI_DIR, "README.md");
  const readme = fs.readFileSync(readmePath, "utf8");

  assert.equal(/[\u4e00-\u9fff]/.test(readme), false, "PyPI README must stay strictly English");
  assert.equal(readme.includes("!"), false, "PyPI README body must stay free of exclamation marks");
  assert.ok(readme.includes("https://dislop.com/"));
  assert.ok(readme.includes("https://github.com/dislop-ai/dislop"));
  assert.ok(readme.includes("npx --yes dislop"));

  const res = spawnSync(
    process.execPath,
    [path.join(ROOT, "bin", "dislop.mjs"), "check", readmePath, "--no-llm", "--fail-on", "warning", "--format", "json"],
    { encoding: "utf8" },
  );
  assert.equal(res.status, 0, `dislop check failed:\n${res.stdout}\n${res.stderr}`);
  const report = JSON.parse(res.stdout);
  const defects = (report.summary?.defects?.error ?? 0) + (report.summary?.defects?.warning ?? 0);
  const suggestions =
    (report.summary?.suggestions?.strong ?? 0) +
    (report.summary?.suggestions?.moderate ?? 0) +
    (report.summary?.suggestions?.hint ?? 0);
  assert.equal(defects, 0, `expected 0 defects, got ${JSON.stringify(report.summary?.defects)}`);
  assert.equal(suggestions, 0, `expected 0 suggestions, got ${JSON.stringify(report.summary?.suggestions)}`);
});

test("PyPI launcher prints crisp 2-line stderr and exits 2 when Node or npx is missing", () => {
  const missingNode = runLauncher(["check", "."], { env: { PATH: "" } });
  assert.equal(missingNode.status, 2);
  const lines = missingNode.stderr.trim().split("\n");
  assert.equal(lines.length, 2, `expected 2 stderr lines, got:\n${missingNode.stderr}`);
  assert.match(lines[0], /dislop v1\.x requires Node\.js >= 20/);
  assert.ok(lines[1].includes(`npx --yes dislop@${PKG_VERSION} check .`));

  const tmpOldNode = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-pypi-oldnode-"));
  const tmpNoNpx = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-pypi-nonpx-"));
  try {
    makeExecutable(path.join(tmpOldNode, "node"), "#!/bin/sh\necho v18.19.0\n");
    makeExecutable(path.join(tmpOldNode, "npx"), "#!/bin/sh\nexit 0\n");
    const oldNode = runLauncher(["check", "."], { env: { PATH: tmpOldNode } });
    assert.equal(oldNode.status, 2);
    assert.equal(oldNode.stderr.trim().split("\n").length, 2);
    assert.match(oldNode.stderr, /v18\.19\.0/);

    makeExecutable(path.join(tmpNoNpx, "node"), "#!/bin/sh\necho v22.5.0\n");
    const noNpx = runLauncher(["check", "."], { env: { PATH: tmpNoNpx } });
    assert.equal(noNpx.status, 2);
    assert.equal(noNpx.stderr.trim().split("\n").length, 2);
    assert.match(noNpx.stderr, /npx was not found on PATH/);
  } finally {
    fs.rmSync(tmpOldNode, { recursive: true, force: true });
    fs.rmSync(tmpNoNpx, { recursive: true, force: true });
  }
});

test("PyPI launcher supports --launcher-version and --version without Node", () => {
  const expected = `dislop ${PKG_VERSION} (PyPI thin launcher -> Node.js CLI)`;

  const launcherVer = runLauncher(["--launcher-version"], { env: { PATH: "" } });
  assert.equal(launcherVer.status, 0);
  assert.equal(launcherVer.stdout.trim(), expected);

  const fallbackVer = runLauncher(["--version"], { env: { PATH: "" } });
  assert.equal(fallbackVer.status, 0);
  assert.equal(fallbackVer.stdout.trim(), expected);
});

test("PyPI launcher delegates CLI and dislop-mcp to npx shim with forwarded stdio and exit code", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-pypi-npx-"));
  try {
    makeExecutable(path.join(tmpDir, "node"), "#!/bin/sh\necho v22.14.0\n");
    makeExecutable(
      path.join(tmpDir, "npx"),
      `#!${process.execPath}
const fs = require("node:fs");
const stdin = fs.readFileSync(0, "utf8");
const payload = {
  argv: process.argv.slice(2),
  stdin,
  pid: process.pid,
  ppid: process.ppid,
};
process.stdout.write(JSON.stringify(payload) + "\\n");
if (process.argv.includes("--fail-code")) {
  process.stderr.write("mock-stderr-line\\n");
  process.exit(17);
}
`,
    );

    const cliRes = runLauncher(["check", "README.md", "--no-llm", "--fail-code"], {
      env: { PATH: tmpDir },
      input: "sample stdin payload",
    });
    assert.equal(cliRes.status, 17);
    assert.equal(cliRes.stderr.trim(), "mock-stderr-line");
    const cliOut = JSON.parse(cliRes.stdout);
    assert.deepEqual(cliOut.argv, ["--yes", `dislop@${PKG_VERSION}`, "check", "README.md", "--no-llm", "--fail-code"]);
    assert.equal(cliOut.stdin, "sample stdin payload");
    if (process.platform !== "win32") {
      // POSIX os.execvpe replaces the Python launcher process directly (child ppid === test runner pid).
      assert.equal(cliOut.ppid, process.pid);
    }

    const verRes = runLauncher(["--version"], { env: { PATH: tmpDir }, input: "" });
    assert.equal(verRes.status, 0);
    const verOut = JSON.parse(verRes.stdout);
    assert.deepEqual(verOut.argv, ["--yes", `dislop@${PKG_VERSION}`, "--version"]);

    const mcpRes = runLauncher(["--stdio"], {
      env: { PATH: tmpDir },
      input: '{"jsonrpc":"2.0"}\n',
      moduleCode: "import sys; from dislop.cli import main_mcp; sys.exit(main_mcp(sys.argv[1:]))",
    });
    assert.equal(mcpRes.status, 0);
    const mcpOut = JSON.parse(mcpRes.stdout);
    assert.deepEqual(mcpOut.argv, ["--yes", "--package", `dislop@${PKG_VERSION}`, "dislop-mcp", "--stdio"]);
    assert.equal(mcpOut.stdin, '{"jsonrpc":"2.0"}\n');
    if (process.platform !== "win32") {
      assert.equal(mcpOut.ppid, process.pid);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("PyPI launcher skips Python wrappers and pyenv-style bash shims (no recursion) and uses verified Node dislop when present", () => {
  const pyDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-pypi-self-"));
  const shimDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-pypi-shim-"));
  const npxDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-pypi-npx2-"));
  const nativeDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-pypi-native-"));
  try {
    // 1. Fake Python dislop launcher on PATH must be skipped rather than recursing.
    const fakePyBin = path.join(pyDir, "dislop");
    makeExecutable(
      fakePyBin,
      "#!/usr/bin/env python3\nfrom dislop.cli import main\nraise SystemExit(main())\n",
    );
    // 2. pyenv/asdf/mise-style bash shim wrapping the Python launcher must ALSO be skipped -> fallback to npx!
    makeExecutable(
      path.join(shimDir, "dislop"),
      `#!/usr/bin/env bash\nset -e\nexec "${fakePyBin}" "$@"\n`,
    );
    makeExecutable(path.join(npxDir, "node"), "#!/bin/sh\necho v22.14.0\n");
    makeExecutable(
      path.join(npxDir, "npx"),
      `#!${process.execPath}
process.stdout.write("via-npx:" + process.argv.slice(2).join(" ") + "\\n");
`,
    );

    const skippedPy = runLauncher(["check", "doc.md"], {
      env: { PATH: `${shimDir}${path.delimiter}${pyDir}${path.delimiter}${npxDir}` },
    });
    assert.equal(skippedPy.status, 0, skippedPy.stderr);
    assert.equal(skippedPy.stdout.trim(), `via-npx:--yes dislop@${PKG_VERSION} check doc.md`);

    // 3. Verified native Node dislop on PATH takes precedence over npx.
    makeExecutable(
      path.join(nativeDir, "dislop"),
      `#!${process.execPath}
process.stdout.write("via-native:" + process.argv.slice(2).join(" ") + "\\n");
`,
    );
    const usedNative = runLauncher(["check", "doc.md"], {
      env: { PATH: `${shimDir}${path.delimiter}${pyDir}${path.delimiter}${nativeDir}${path.delimiter}${npxDir}` },
    });
    assert.equal(usedNative.status, 0, usedNative.stderr);
    assert.equal(usedNative.stdout.trim(), "via-native:check doc.md");

    // 4. Nested python -m dislop call succeeds cleanly (no broad inherited recursion env lock).
    const nested = runLauncher(["check", "nested.md"], {
      env: {
        PATH: `${shimDir}${path.delimiter}${pyDir}${path.delimiter}${npxDir}`,
        DISLOP_PYPI_LAUNCHER_ACTIVE: "1",
      },
    });
    assert.equal(nested.status, 0, nested.stderr);
    assert.equal(nested.stdout.trim(), `via-npx:--yes dislop@${PKG_VERSION} check nested.md`);
  } finally {
    fs.rmSync(pyDir, { recursive: true, force: true });
    fs.rmSync(shimDir, { recursive: true, force: true });
    fs.rmSync(npxDir, { recursive: true, force: true });
    fs.rmSync(nativeDir, { recursive: true, force: true });
  }
});
