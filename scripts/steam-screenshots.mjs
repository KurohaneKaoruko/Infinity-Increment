// Capture the actual packaged Windows game at Steam's store screenshot size.
// Advance the browser clock to exercise the same offline settlement as a
// returning player. No save payloads, gameplay state or page styles are injected.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";

export async function captureStore(page) {
  const dir = resolve("release/steam/screenshots");
  mkdirSync(dir, { recursive: true });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.clock.install();
  const initial = await page.evaluate(() => JSON.parse(localStorage.getItem("infinity.save")));
  assert.equal(initial?.rung, 1, "Store capture requires a fresh isolated save");
  assert.equal(initial?.era, 0);
  assert.equal(initial?.practice?.solved?.length, 0);
  assert.equal(await page.locator(".era-stage").count(), 0);
  await page.locator(".settings-toggle").click();
  for (const name of ["放大文字", "减少动态效果"]) {
    const toggle = page.getByRole("switch", { name, exact: true });
    if (await toggle.getAttribute("aria-checked") !== "true") await toggle.click();
  }
  await page.getByRole("button", { name: "关闭设置" }).click();
  const dismiss = async () => {
    if (await page.locator(".offline-report button").count()) await page.locator(".offline-report button").click();
  };
  const advance = async ms => {
    await page.clock.fastForward(ms);
    await page.clock.runFor(100);
    await dismiss();
    await page.clock.runFor(100);
  };
  const tab = async name => {
    await page.locator("[data-tab=" + name + "]").click();
    await page.clock.runFor(100);
  };
  const shots = [];
  const shot = async (name, description) => {
    await page.clock.runFor(100);
    await page.evaluate(() => { window.scrollTo(0, 0); return document.fonts.ready; });
    await page.mouse.move(1910, 1070);
    const data = await page.screenshot({ path: join(dir, name + ".png"), animations: "disabled" });
    assert.equal(data.readUInt32BE(16), 1920);
    assert.equal(data.readUInt32BE(20), 1080);
    shots.push({ file: name + ".png", description });
  };
  await advance(15 * 60_000);
  assert.equal(await page.locator(".era-stage").count(), 0);
  assert.match(await page.locator(".stage").innerText(), /迭代幂次/,
    "15-minute capture should show the early operation ladder");
  await shot("01-operations", "自动部署与运算阶梯");
  await page.locator(".focus-toggle").click();
  await advance(20_000);
  await shot("02-focus", "专注挂机与本级突破倒计时");
  await page.locator(".focus-toggle").click();
  await tab("shop");
  await shot("03-generators", "跨级保留的算力生成器与回本时间");
  await tab("ops");
  await advance(3 * 3600_000);
  await page.locator(".era-stage").waitFor();
  await shot("04-era", "自动运行的超限纪元");
  await tab("practice");
  await page.getByLabel("选择章节", { exact: true }).selectOption("0");
  await page.locator(".chapter-list button").first().click();
  // The first optional puzzle starts at 1. Three additions of 3 reach 10.
  await page.getByRole("button", { name: "+ 3", exact: true }).click({ clickCount: 1 });
  await page.getByRole("button", { name: "+ 3", exact: true }).click({ clickCount: 1 });
  await page.getByRole("button", { name: "+ 3", exact: true }).click({ clickCount: 1 });
  await page.clock.runFor(100);
  await shot("05-optional-puzzle", "额外奖励小游戏的首次完成");
  await tab("codex");
  await page.getByRole("button", { name: "乘法", exact: true }).click();
  await page.getByLabel("左边的序数", { exact: true }).selectOption({ label: "2" });
  await page.getByLabel("右边的序数", { exact: true }).selectOption({ label: "ω" });
  assert.match(await page.locator(".lab-results").innerText(), /2 · ω = ω\s+ω · 2 = ω·2/);
  await shot("06-ordinal-lab", "数学图鉴与两种次序的序数乘法");
  writeFileSync(join(dir, "capture.json"), JSON.stringify({
    source: "packaged Windows WebView2", width: 1920, height: 1080,
    clock: "accelerated browser clock, actual offline settlement",
    playerSettings: { largeText: true, reducedMotion: true }, shots,
  }, null, 2) + "\n");
  console.log("Captured", shots.length, "unaltered gameplay screenshots in", dir);
}
