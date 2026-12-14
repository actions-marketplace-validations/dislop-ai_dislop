import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { collectWebSnapshot } from "./web-snapshot.mjs";

export const viewports = [{ width: 390, height: 844 }, { width: 1440, height: 900 }];

export async function previewTarget(input, cwd) {
  if (!/^[a-z]+:/i.test(input) || /^[a-z]:[\\/]/i.test(input)) {
    if (!/\.html?$/i.test(input)) throw new Error("Pass a standalone .html file or a local preview URL.");
    const file = path.resolve(cwd, input);
    return { html: await readFile(file, "utf8") };
  }
  const url = new URL(input);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("Use a trusted preview on localhost, 127.0.0.1 or [::1].");
  }
  return { url };
}

export async function launchBrowser(cwd) {
  const project = createRequire(path.join(cwd, "package.json"));
  let chromium;
  try {
    ({ chromium } = project("playwright"));
  } catch {
    throw new Error("Web review needs Playwright in the current project. Run npm install -D playwright and npx playwright install chromium.");
  }
  try {
    return await chromium.launch(existsSync(chromium.executablePath()) ? {} : { channel: "chrome" });
  } catch {
    throw new Error("Could not launch Chromium or Chrome. Run npx playwright install chromium.");
  }
}

// Use fresh contexts. A static file gets no script execution or external assets.
// A running app gets read-only requests to its own preview origin, with no redirects.
export async function captureViewport(browser, target, viewport) {
  const context = await browser.newContext({
    viewport, javaScriptEnabled: !!target.url, serviceWorkers: "block", reducedMotion: "reduce",
  });
  try {
    if (!context.routeWebSocket) throw new Error("Web review requires Playwright 1.48 or later.");
    let blocked = 0;
    await context.routeWebSocket("**/*", socket => socket.close());
    await context.route("**/*", async route => {
      const request = route.request();
      if (!target.url || new URL(request.url()).origin !== target.url.origin ||
          !["GET", "HEAD"].includes(request.method())) {
        blocked++;
        return route.abort();
      }
      try {
        const response = await route.fetch({ maxRedirects: 0, timeout: 12000 });
        if (response.status() < 300 || response.status() >= 400) return await route.fulfill({ response });
      } catch { /* Count an unavailable asset as missing coverage. */ }
      blocked++;
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    if (target.url) {
      const response = await page.goto(target.url.href, { waitUntil: "load" });
      if (!response?.ok()) throw new Error("Local preview did not load successfully.");
    } else {
      await page.setContent(target.html);
    }
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const scripted = !target.url && /<script[\s>]/i.test(target.html);
    const externalAssets = !target.url && /<link\b[^>]*\bstylesheet\b|<img\b[^>]*\bsrc=["'](?!data:)/i.test(target.html);
    const snapshot = await page.evaluate(collectWebSnapshot);
    const image = await page.screenshot({ animations: "disabled", caret: "hide" });
    return { snapshot, image, blocked, scripted, externalAssets };
  } finally {
    await context.close();
  }
}
