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
LAUNCHER_ENV_GUARD = "DISLOP_PYPI_LAUNCHER_ACTIVE"
_NODE_VERSION_RE = re.compile(r"^v?(\d+)(?:\.\d+)*")


def _launcher_version_line() -> str:
    return f"dislop {__version__} (PyPI thin launcher -> Node.js CLI)"


def _parse_node_major(raw_version: str) -> int | None:
    match = _NODE_VERSION_RE.match(raw_version.strip())
    if not match:
        return None
    return int(match.group(1))


def _detect_node(path_env: str | None) -> tuple[str | None, int | None]:
    if not path_env:
        return (None, None)
    node_bin = shutil.which("node", path=path_env)
    if not node_bin:
        return (None, None)
    try:
        proc = subprocess.run(
            [node_bin, "--version"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
    except OSError:
        return (None, None)
    except subprocess.TimeoutExpired:
        return (None, None)
    if proc.returncode != 0:
        return (None, None)
    raw = proc.stdout.strip()
    return (raw, _parse_node_major(raw))


def _is_self_or_python_launcher(candidate: str) -> bool:
    try:
        real_candidate = os.path.realpath(candidate)
    except OSError:
        return True

    if sys.argv and sys.argv[0]:
        try:
            if os.path.exists(sys.argv[0]) and real_candidate == os.path.realpath(sys.argv[0]):
                return True
        except OSError:
            pass

    try:
        with open(real_candidate, "rb") as handle:
            head = handle.read(512)
    except OSError:
        return True

    if head.startswith(b"#!"):
        first_line = head.splitlines()[0].lower()
        if b"node" in first_line:
            return False
        if b"python" in first_line:
            return True

    if b"dislop.cli" in head or b"from dislop" in head or b"import dislop" in head:
        return True

    if os.name == "nt" and head.startswith(b"MZ"):
        try:
            if os.path.dirname(real_candidate) == os.path.dirname(os.path.realpath(sys.executable)):
                return True
        except OSError:
            pass

    return False


def _candidate_names(binary_name: str) -> list[str]:
    if os.name != "nt":
        return [binary_name]
    pathext = os.environ.get("PATHEXT", ".CMD;.BAT;.EXE")
    exts = [ext.strip() for ext in pathext.split(os.pathsep) if ext.strip()]
    names: list[str] = []
    for ext in exts:
        names.append(f"{binary_name}{ext.lower()}")
        names.append(f"{binary_name}{ext.upper()}")
    names.append(binary_name)
    return names


def _find_native_binary(binary_name: str, path_env: str | None) -> str | None:
    if not path_env or os.environ.get(LAUNCHER_ENV_GUARD) == "1":
        return None
    names = _candidate_names(binary_name)
    for directory in path_env.split(os.pathsep):
        if not directory:
            continue
        for name in names:
            candidate = os.path.join(directory, name)
            if not os.path.isfile(candidate):
                continue
            if os.name != "nt" and not os.access(candidate, os.X_OK):
                continue
            if _is_self_or_python_launcher(candidate):
                continue
            return candidate
    return None


def _build_command(
    binary_name: str, args: list[str], path_env: str | None
) -> tuple[list[str] | None, str | None]:
    if os.environ.get(LAUNCHER_ENV_GUARD) == "1":
        return (None, "could not resolve native dislop or npx without recursion")

    raw_ver, major = _detect_node(path_env)
    if major is None:
        detail = f"unrecognized node version: {raw_ver}" if raw_ver else "node was not found on PATH"
        return (None, detail)
    if major < MIN_NODE_MAJOR:
        return (None, f"found node {raw_ver}")

    native_bin = _find_native_binary(binary_name, path_env)
    if native_bin:
        return ([native_bin, *args], None)

    npx_bin = shutil.which("npx", path=path_env)
    if not npx_bin:
        return (None, "npx was not found on PATH")

    package_spec = f"dislop@{__version__}"
    if binary_name == "dislop-mcp":
        return ([npx_bin, "--yes", "--package", package_spec, "dislop-mcp", *args], None)
    return ([npx_bin, "--yes", package_spec, *args], None)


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

    child_env = os.environ.copy()
    child_env[LAUNCHER_ENV_GUARD] = "1"
    try:
        proc = subprocess.run(cmd, env=child_env, check=False)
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
