import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runCli } from "../src/cli-main.mjs";
import { previewTarget } from "../src/runtime/web-browser.mjs";

test("web takes one local target and rejects unsupported options before launching", async () => {
  for (const target of ["https://example.org", "file:///tmp/x", "http://localhost.example.com", "http://x@localhost", "page.jsx"]) {
    await assert.rejects(previewTarget(target, "."));
  }
  for (const host of ["127.0.0.1", "localhost", "[::1]"]) {
    assert.equal((await previewTarget(`http://${host}:4000`, ".")).url.hostname, host);
  }
  for (const args of [[], ["a.html", "b.html"], ["a.html", "--auto"]]) {
    let message = "";
    assert.equal(await runCli(["web", ...args], { stderr: { write: s => message += s } }), 2);
    assert.match(message, /Usage: dislop web/);
  }
});

function fakeBrowser(fail) {
  const closed = [];
  const launchBrowser = async () => ({
    async newContext({ viewport, javaScriptEnabled }) {
      assert.equal(javaScriptEnabled, false);
      return {
        routeWebSocket() {}, route() {},
        newPage: async () => ({
          setDefaultTimeout() {},
          async setContent() { if (fail) throw new Error("Render failed"); },
          evaluate: () => ({ ...viewport, elements: [], truncated: false }),
          screenshot() {
            const header = Buffer.alloc(24);
            header.write("89504e470d0a1a0a", "hex");
            header.writeUInt32BE(viewport.width, 16);
            header.writeUInt32BE(viewport.height, 20);
            return header;
          },
        }),
        close() { closed.push(viewport.width); },
      };
    },
    close() { closed.push("browser"); },
  });
  return { launchBrowser, closed };
}

test("web returns coverage, produces a portable comparison and never overwrites a review", async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), "dislop-web-test-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await writeFile(path.join(cwd, "page.html"), "<main></main>");
  const run = async (args, fail = false) => {
    let out = "", err = "";
    const { launchBrowser, closed } = fakeBrowser(fail);
    const code = await runCli(["web", "page.html", "--json", ...args], {
      cwd, launchBrowser, stdout: { write: s => out += s }, stderr: { write: s => err += s },
    });
    return { code, out, err, closed };
  };
  const first = await run(["--out", "first"]);
  assert.equal(first.code, 0, first.err);
  assert.deepEqual(first.closed, [390, 1440, "browser"]);
  const { views } = JSON.parse(first.out);
  assert.deepEqual(views.map(v => v.width), [390, 1440]);
  assert.ok(views.every(v => v.warnings.length));
  const second = await run(["--compare", "first", "--out", "second"]);
  assert.equal(second.code, 0, second.err);
  assert.equal(JSON.parse(second.out).comparison, true);
  const output = file => readFile(path.join(cwd, "second", file), "utf8");
  assert.match(await output("index.html"), /before-1440.png/);
  assert.match(await output("agent.md"), /one region/);
  assert.equal((await run(["--out", "first"])).code, 2);
  const failed = await run(["--out", "incomplete"], true);
  assert.deepEqual(failed.closed, [390, "browser"]);
  assert.equal(failed.code, 2);
  assert.match(failed.err, /Render failed/);
});
