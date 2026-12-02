"""Thin CLI and MCP launcher delegating to the Node.js dislop package."""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
from typing import Sequence

from . import __version__

MIN_NODE_MAJOR = 20
_NODE_VERSION_RE = re.compile(r"^v?(\d+)(?:\.\d+)*")
_WINDOWS_JS_REF_RE = re.compile(
    r"""(?:"([^"\r\n]*?(?:dislop(?:-mcp)?\.mjs|npx-cli\.js))"|'([^'\r\n]*?(?:dislop(?:-mcp)?\.mjs|npx-cli\.js))'|([^\s"'`]+?(?:dislop(?:-mcp)?\.mjs|npx-cli\.js)))""",
    re.IGNORECASE,
)


def _launcher_version_line() -> str:
    return f"dislop {__version__} (PyPI thin launcher -> Node.js CLI)"


def _parse_node_major(raw_version: str) -> int | None:
    match = _NODE_VERSION_RE.match(raw_version.strip())
    if not match:
        return None
    return int(match.group(1))


def _detect_node(path_env: str | None) -> tuple[str | None, str | None, int | None]:
    if not path_env:
        return (None, None, None)
    node_bin = shutil.which("node", path=path_env)
    if not node_bin:
        return (None, None, None)
    try:
        proc = subprocess.run(
            [node_bin, "--version"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        return (node_bin, None, None)
    if proc.returncode != 0:
        return (node_bin, None, None)
    raw = proc.stdout.strip()
    return (node_bin, raw, _parse_node_major(raw))


def _resolve_windows_shim_js(shim_path: str, expected_script: str) -> str | None:
    try:
        with open(shim_path, "rb") as handle:
            content = handle.read(4096).decode("utf-8", errors="ignore")
    except OSError:
        return None

    shim_dir = os.path.dirname(os.path.abspath(shim_path))
    for match in _WINDOWS_JS_REF_RE.finditer(content):
        raw_ref = (match.group(1) or match.group(2) or match.group(3) or "").strip()
        if not raw_ref:
            continue
        cleaned = re.sub(r"^%dp0%[\\/]*", "", raw_ref, flags=re.IGNORECASE)
        cleaned = re.sub(r"^\$basedir[\\/]*", "", cleaned, flags=re.IGNORECASE)
        cleaned = cleaned.replace("/", os.sep).replace("\\", os.sep)
        if not cleaned.lower().endswith(expected_script.lower()):
            continue
        resolved = cleaned if os.path.isabs(cleaned) else os.path.normpath(os.path.join(shim_dir, cleaned))
        if os.path.isfile(resolved):
            return resolved
    return None


def _is_verified_node_posix_binary(candidate: str) -> bool:
    try:
        real_candidate = os.path.realpath(candidate)
    except OSError:
        return False

    if not os.path.isfile(real_candidate) or not os.access(candidate, os.X_OK):
        return False

    try:
        with open(real_candidate, "rb") as handle:
            head = handle.read(512)
    except OSError:
        return False

    if head.startswith(b"#!"):
        first_line = head.splitlines()[0].lower()
        return b"node" in first_line

    return real_candidate.lower().endswith((".mjs", ".js", ".cjs"))


def _find_native_command(
    binary_name: str, path_env: str | None, node_bin: str
) -> list[str] | None:
    if not path_env:
        return None

    expected_script = "dislop-mcp.mjs" if binary_name == "dislop-mcp" else "dislop.mjs"

    if os.name == "nt":
        # Positive Windows detection: accept only npm .cmd/.bat/.ps1 shims pointing to Node dislop(.mjs)
        # and invoke [node_bin, entry_js] directly so cmd.exe never parses user args (e.g. `&`).
        # Never accept unverified PE `.exe` launchers (pip/uv tool/pipx Python shims).
        shim_names = [f"{binary_name}.cmd", f"{binary_name}.bat", f"{binary_name}.ps1"]
        for directory in path_env.split(os.pathsep):
            if not directory:
                continue
            for name in shim_names:
                candidate = os.path.join(directory, name)
                if not os.path.isfile(candidate):
                    continue
                entry_js = _resolve_windows_shim_js(candidate, expected_script)
                if entry_js:
                    return [node_bin, entry_js]
        return None

    for directory in path_env.split(os.pathsep):
        if not directory:
            continue
        candidate = os.path.join(directory, binary_name)
        if not os.path.isfile(candidate):
            continue
        if _is_verified_node_posix_binary(candidate):
            return [candidate]
    return None


def _resolve_npx_prefix(path_env: str | None, node_bin: str) -> list[str] | None:
    npx_bin = shutil.which("npx", path=path_env)
    if not npx_bin:
        return None

    if os.name == "nt" and npx_bin.lower().endswith((".cmd", ".bat")):
        npx_dir = os.path.dirname(os.path.abspath(npx_bin))
        direct_cli = os.path.join(npx_dir, "node_modules", "npm", "bin", "npx-cli.js")
        if os.path.isfile(direct_cli):
            return [node_bin, direct_cli]
        resolved = _resolve_windows_shim_js(npx_bin, "npx-cli.js")
        if resolved:
            return [node_bin, resolved]

    return [npx_bin]


def _build_command(
    binary_name: str, args: list[str], path_env: str | None
) -> tuple[list[str] | None, str | None]:
    node_bin, raw_ver, major = _detect_node(path_env)
    if major is None or not node_bin:
        detail = f"unrecognized node version: {raw_ver}" if raw_ver else "node was not found on PATH"
        return (None, detail)
    if major < MIN_NODE_MAJOR:
        return (None, f"found node {raw_ver}")

    native_cmd = _find_native_command(binary_name, path_env, node_bin)
    if native_cmd:
        return ([*native_cmd, *args], None)

    npx_prefix = _resolve_npx_prefix(path_env, node_bin)
    if not npx_prefix:
        return (None, "npx was not found on PATH")

    package_spec = f"dislop@{__version__}"
    if binary_name == "dislop-mcp":
        return ([*npx_prefix, "--yes", "--package", package_spec, "dislop-mcp", *args], None)
    return ([*npx_prefix, "--yes", package_spec, *args], None)


def _print_missing_runtime_error(reason: str, binary_name: str) -> None:
    if binary_name == "dislop-mcp":
        direct_cmd = f"npx --yes --package dislop@{__version__} dislop-mcp"
    else:
        direct_cmd = f"npx --yes dislop@{__version__} check ."
    sys.stderr.write(
        f"dislop v1.x requires Node.js >= {MIN_NODE_MAJOR} ({reason}).\n"
        f"Install Node.js >= {MIN_NODE_MAJOR} from https://nodejs.org, then run: {direct_cmd}\n"
    )


def _delegate(binary_name: str, argv: Sequence[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)

    if args == ["--launcher-version"]:
        sys.stdout.write(f"{_launcher_version_line()}\n")
        return 0

    path_env = os.environ.get("PATH", "")
    cmd, error_reason = _build_command(binary_name, args, path_env)
    if cmd is None:
        if args == ["--version"]:
            sys.stdout.write(f"{_launcher_version_line()}\n")
            return 0
        _print_missing_runtime_error(
            error_reason or f"Node.js >= {MIN_NODE_MAJOR} and npx are required",
            binary_name,
        )
        return 2

    if os.name == "posix":
        sys.stdout.flush()
        sys.stderr.flush()
        try:
            os.execvpe(cmd[0], cmd, os.environ.copy())
        except OSError as exc:
            _print_missing_runtime_error(str(exc), binary_name)
            return 2

    try:
        proc = subprocess.run(cmd, env=os.environ.copy(), check=False)
    except KeyboardInterrupt:
        return 130
    except OSError as exc:
        _print_missing_runtime_error(str(exc), binary_name)
        return 2

    if proc.returncode < 0:
        return 128 + (-proc.returncode)
    return proc.returncode


def main(argv: Sequence[str] | None = None) -> int:
    return _delegate("dislop", argv)


def main_mcp(argv: Sequence[str] | None = None) -> int:
    return _delegate("dislop-mcp", argv)
