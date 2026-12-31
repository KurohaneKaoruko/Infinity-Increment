// Run on the actual production build. Requires Playwright and Chromium.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";

const entry = readFileSync("release/toy/index.html");
const key = "infinity-increment.toy.infinity.save";
const path = "/toy/infinity-increment/index.html";
const screenshots = "output/playwright/toy";
mkdirSync(screenshots, { recursive: true });
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === path) {
    res.writeHead(200, { "Content-Type": "text/html;charset=utf-8" });
    return res.end(entry);
  }
  if (url.pathname === "/embed") {
    const sandbox = url.search ? " sandbox='allow-scripts'" : "";
    res.writeHead(200, { "Content-Type": "text/html;charset=utf-8" });
    return res.end("<!doctype html><meta name='viewport' content='width=device-width'><link rel='icon' href='data:,'>" +
      "<style>body{margin:0}iframe{display:block;width:100vw;height:100vh;border:none}</style>" +
      "<iframe" + sandbox + " src='" + path + "?from=preview#start'></iframe>");
  }
  res.writeHead(404).end();
});
const browser = await chromium.launch();
const failures = [];
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  for (const sandbox of [false, true]) {
    const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(20000);
    page.on("pageerror", error => failures.push(error.message));
    page.on("console", m => { if (m.type() === "error") failures.push(m.text()); });
    page.on("request", req => {
      if (!req.isNavigationRequest() || !req.url().startsWith(base + "/")) failures.push(req.url());
    });
    await page.clock.install({ time: new Date("2026-12-29T00:00:00Z") });
    await page.goto(base + "/embed" + (sandbox ? "?isolated" : ""));
    const game = page.frameLocator("iframe");
    const by = selector => game.locator(selector);
    const tap = selector => by(selector).tap();
    const shot = name => page.screenshot({ path: screenshots + "/" + name + ".png" });
    await by(".stage").waitFor();
    await page.clock.fastForward(8000);
    assert.match(await by(".device-count").innerText(), /[1-8] \/ 8/);
    assert.equal(await by(".storage-warning").count(), Number(sandbox));
    assert.equal(await by(".tab").count(), 5);
    assert.equal(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length)), 0);
    await shot(sandbox ? "restricted" : "mobile");
    if (sandbox) {
      await tap(".manual");
      await tap(".settings-toggle");
      assert.ok(await by(".settings-save button").isDisabled());
      await page.close();
      continue;
    }
    assert.equal(await page.evaluate(() => localStorage.getItem("infinity.save")), null);
    const saved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
    await tap(".settings-toggle");
    await tap(".settings-list button:nth-child(1)");
    await tap(".settings-list button:nth-child(2)");
    await tap(".settings-save button");
    assert.ok((await saved()).drivers >= 1);
    await shot("settings");
    await tap(".settings-hero button");
    await tap(".focus-toggle");
    await page.clock.fastForward(6 * 60 * 1000);
    await by(".focus-panel").waitFor();
    await shot("focus");
    await tap(".focus-toggle");
    assert.ok((await saved()).rung >= 2);
    await tap(".theme-toggle");
    await tap("[data-tab=practice]");
    await tap(".operations button:first-child");
    const previous = await saved();
    assert.deepEqual(previous.practice.moves, [0]);
    await page.reload();
    await by(".large-text.reduced-motion[data-theme=light] .stage").waitFor();
    assert.deepEqual((await saved()).practice.moves, [0]);
    assert.ok((await saved()).rung >= previous.rung);
    for (const [width, height] of [[320,568],[360,740],[390,844],[667,375],[820,920],[960,600],[1280,720]]) {
      await page.setViewportSize({ width, height });
      for (const tab of ["ops", "shop", "ladder", "codex", "practice"]) {
        await tap("[data-tab=" + tab + "]");
        assert.equal(await by("textarea, input:not([type=range]):not([type=checkbox]), [contenteditable]").count(), 0);
        const overflow = await by("html").evaluate(el => el.scrollWidth - el.clientWidth);
        if (overflow > 1) failures.push({ width, tab, overflow });
        if (width === 320 || width === 1280) await shot(tab + "-" + width);
      }
    }
    await page.context().setOffline(true);
    await tap("[data-tab=ops]");
    await page.clock.fastForward(86400000);
    await by(".offline-report").waitFor();
    assert.equal((await saved()).phase, "era");
    await tap(".offline-report button");
    await tap(".focus-toggle");
    await shot("era");
    await page.close();
  }
  assert.deepEqual(failures, []);
  console.log("Toy passed: subpath iframe, touch, storage isolation and persistence, blocked storage, 35 layouts, offline era, no requests");
} finally {
  await browser.close();
  server.close();
}
