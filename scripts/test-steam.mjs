// Exercise only this test's WebView2 instance, with isolated game and browser profiles.
import { chromium } from "playwright";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, rmdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";

const depot = resolve("release/steam/windows");
const dest = resolve("output/playwright/windows");
mkdirSync(dest, { recursive: true });
const profile = mkdtempSync(join(dest, "profile-"));
const storage = join(profile, "app.infinity.terminal", "saves");
const save = join(storage, "save.json");
const backup = join(storage, "save.backup.json");
const read = file => JSON.parse(readFileSync(file, "utf8"));
const launch = (suffix, data = profile) => spawn(join(depot, "infinity.exe"), [], {
  cwd: depot, windowsHide: true, stdio: "inherit",
  env: { ...process.env, APPDATA: data, WEBVIEW2_USER_DATA_FOLDER: join(data, suffix),
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=0 --no-first-run" },
});

function requestClose(game) {
  // Only this child process, using the same close event as the title bar.
  execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
    "if (-not [Diagnostics.Process]::GetProcessById(" + game.pid + ").CloseMainWindow()) {exit 1}"],
    { windowsHide: true });
}

async function waitFor(fn, label, process) {
  const until = Date.now() + 60000;
  while (Date.now() < until) {
    if (process.exitCode !== null) throw new Error(label + ": game exited " + process.exitCode);
    const result = await fn();
    if (result) return result;
    await delay(300);
  }
  throw new Error("Timed out waiting for " + label);
}

async function session(suffix, check, confirmQuit = false, data = profile) {
  const game = launch(suffix, data);
  const errors = [];
  let browser;
  try {
    const port = await waitFor(() => {
      for (const dir of ["EBWebView", ""]) {
        try { return Number(readFileSync(join(data, suffix, dir, "DevToolsActivePort"), "utf8").split("\n")[0]); }
        catch { /* WebView2 has not started yet */ }
      }
    }, "isolated WebView2", game);
    browser = await chromium.connectOverCDP("http://127.0.0.1:" + port);
    const page = await waitFor(() => browser.contexts().flatMap(c => c.pages()).find(p =>
      /^(https?:\/\/tauri\.localhost|tauri:\/\/localhost)\//.test(p.url())), "embedded frontend", game);
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    page.setDefaultTimeout(60000);
    await page.locator(".stage").waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.fonts.check("14px JuliaMono")));
    assert.equal(await page.locator("[data-tab=board]").count(), 0);
    await check(page, game);
    await page.screenshot({ path: join(dest, suffix + ".png") });
    const exited = once(game, "exit");
    requestClose(game);
    if (confirmQuit) {
      await page.getByText("无法保存当前进度。", { exact: false }).waitFor();
      const payload = JSON.parse(Buffer.from(await page.locator("textarea").inputValue(), "base64").toString());
      assert.deepEqual(payload.practice.moves, [0]);
      await page.screenshot({ path: join(dest, "exit-warning.png") });
      await page.getByText("取消退出").click();
      await page.locator(".modal").waitFor({ state: "detached" });
      assert.equal(game.exitCode, null);
      requestClose(game);
      await page.getByText("仍要退出").click({ noWaitAfter: true }).catch(e => {
        if (!/closed/.test(e.message)) throw e;
      });
    }
    const [code] = await Promise.race([exited, delay(20000, [], { ref: false })]);
    assert.equal(code, 0, "game did not close normally");
    assert.deepEqual(errors, []);
  } finally {
    if (browser?.isConnected()) await browser.close();
    if (game.exitCode === null) game.kill();
  }
}

console.log("Isolated test profile:", profile);
await session("fresh", async (page, game) => {
  await waitFor(() => { try { return read(save).version === 3; } catch { return false; } }, "first native save", game);
  const second = launch("duplicate");
  try {
    const [code] = await Promise.race([once(second, "exit"), delay(20000, [], { ref: false })]);
    assert.equal(code, 0, "a second copy must exit without changing the game");
  } finally { if (second.exitCode === null) second.kill(); }
  await page.keyboard.press("f");
  await page.waitForFunction(async () => window.__TAURI__.window.getCurrentWindow().isFullscreen());
  await page.keyboard.press("Escape");
  await page.waitForFunction(async () => !await window.__TAURI__.window.getCurrentWindow().isFullscreen());
  await page.locator(".settings-toggle").click();
  await page.getByText("本地文件已同步").waitFor();
  await page.screenshot({ path: join(dest, "settings.png") });
  await page.keyboard.press("Escape");
  await page.locator("[data-tab=practice]").click();
  await page.locator(".operations button").first().click();
  await page.locator("[data-tab=ops]").click();
  await page.locator(".manual").click();
});
assert.deepEqual(read(save).practice.moves, [0]);
const known = { ...read(save), lastSeen: Date.now() - 3600000 };
writeFileSync(backup, JSON.stringify(known));
writeFileSync(save, "truncated");
await session("recovered", async page => {
  await page.locator(".offline-report").waitFor();
  await page.locator(".settings-toggle").click();
  await page.getByText("本地文件已同步").waitFor();
  await page.keyboard.press("Escape");
});
assert.deepEqual(read(save).practice.moves, [0]);
assert.ok(read(save).rung > known.rung || read(save).phase === "era");
assert.deepEqual(read(backup).practice.moves, [0]);

// Simulate a failed atomic replace in this test profile. The player's real
// browser profile and files are never opened by these sessions.
const obstacle = join(storage, "save.json.tmp");
await session("retry", async page => {
  await page.locator(".settings-toggle").click();
  await page.getByText("本地文件已同步").waitFor();
  mkdirSync(obstacle);
  try {
    await page.locator(".settings-save button").click();
    await page.getByText("已保存到应用缓存，未写入存档文件。").waitFor();
    await page.locator(".storage-warning").waitFor();
  } finally { rmdirSync(obstacle); }
  await page.locator(".settings-save button").click();
  await page.getByText("已保存当前进度。").waitFor();
  await page.getByText("本地文件已同步").waitFor();
  assert.equal(await page.locator(".storage-warning").count(), 0);
});
const beforeFailure = readFileSync(save, "utf8");
mkdirSync(obstacle);
try {
  await session("unsaved", async page => {
    await page.locator(".storage-warning").waitFor();
    await page.evaluate(() => {
      Storage.prototype.setItem = () => { throw new DOMException("No storage", "QuotaExceededError"); };
    });
    await page.locator(".settings-toggle").click();
    await page.locator(".settings-save button").click();
    await page.getByText("保存失败，本次进度仅在当前窗口保留。").waitFor();
    await page.keyboard.press("Escape");
  }, true);
  assert.equal(readFileSync(save, "utf8"), beforeFailure);
} finally { rmdirSync(obstacle); }
console.log("Windows passed: boot, file saves, duplicate launch, fullscreen, recovery, offline progress, failed writes, retry, safe close");

if (process.argv.includes("--screenshots")) {
  const { captureStore } = await import("./steam-screenshots.mjs");
  // Start a new run using this session's isolated, empty file and WebView slots.
  const empty = mkdtempSync(join(dest, "capture-"));
  await session("screenshots", page => captureStore(page), false, empty);
}
