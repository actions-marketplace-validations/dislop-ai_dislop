# dislop

`dislop` moved to a single-stack Node.js `>= 20` micro-kernel in v1.0+.

This PyPI package is a lightweight launcher so existing Python workflows (`uvx dislop`, `pipx run dislop`, or `pip install dislop`) keep working. When you run `dislop` or `dislop-mcp`, the launcher checks for Node.js `>= 20` and delegates to a local Node.js `dislop` binary on `PATH` or to `npx --yes dislop@<version>`.

## Direct Node.js usage

With Node.js `>= 20` installed, run the CLI directly with `npx`:

```bash
npx --yes dislop check .
```

Start the stdio MCP server with `npx`:

```bash
npx --yes --package dislop dislop-mcp
```

## Python launcher usage

Run via `uvx`:

```bash
uvx dislop check .
```

Or install into a Python environment:

```bash
pip install dislop
dislop check .
dislop --launcher-version
```

## Requirements

- Python `>= 3.9` for this launcher package
- Node.js `>= 20` with `npx` on `PATH` for running the `dislop` CLI and MCP server

If Node.js `>= 20` or `npx` is missing, the launcher writes the direct `npx` command to `stderr` and exits with status `2`.

## Links

- Website and browser workbench: https://dislop.com/
- Source repository and docs: https://github.com/dislop-ai/dislop
- npm package: https://www.npmjs.com/package/dislop
