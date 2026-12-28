import { describe, it, expect, vi, afterEach } from "vitest";
import { findCodex, searchCodex, CODEX } from "./codex";
import { formatMoney, formatSeconds, formatEta } from "./format";
import { bn } from "../core/bignum";
import { render } from "solid-js/web";
import App from "./App";
import { CLIMB_RUNGS } from "../core/game/ops";

describe("codex data (点选图鉴)", () => {
  it("every entry is reachable via at least one alias", () => {
    for (const c of CODEX) {
      expect(findCodex(c.id)?.id).toBe(c.id);
      expect(findCodex(c.aliases[0] ?? "")?.id).toBe(c.id);
    }
  });

  it("distinguishes the two omega glyphs", () => {
    expect(findCodex("Ω")?.id).toBe("absolute");
    expect(findCodex("ω")?.id).toBe("omega");
    expect(searchCodex("Ω").map(c => c.id)).toEqual(["absolute"]);
    expect(searchCodex("ω").map(c => c.id)).not.toContain("absolute");
  });

  it("searches titles, symbols and aliases with exact results first", () => {
    expect(searchCodex("  ")).toEqual(CODEX);
    expect(searchCodex("  VEBLEN ")[0]?.id).toBe("veblen");
    expect(searchCodex("序数")[0]?.id).toBe("ordinal");
    expect(searchCodex("Γ₀")[0]?.id).toBe("gamma0");
    expect(searchCodex("test-no-results")).toHaveLength(0);
  });

  it("entries carry readable explanations", () => {
    for (const c of CODEX) {
      expect(c.title.length).toBeGreaterThan(0);
      expect(c.text.length).toBeGreaterThan(10);
    }
  });
});

describe("formatting", () => {
  it("small numbers stay plain, large go scientific", () => {
    expect(formatMoney(bn("1"))).toBe("1");
    expect(formatMoney(bn("0.15"))).toBe("0.15");
    expect(formatEta(0.3)).toBe("1 秒");
    expect(formatEta(63.1)).toBe("1 分 04 秒");
    expect(formatEta(86400 * 1.14938e26)).toBe("1.15e26 天");
    expect(formatMoney(bn("1234.5"))).toBe("1,234");
    expect(formatMoney(bn("1e15"))).toBe("1e15");
    expect(formatMoney(bn("1.5e45"))).toBe("1.5e45");
    expect(formatMoney(bn("9.9999e45"))).toBe("1e46");
  });

  it("offline duration formats readably", () => {
    expect(formatSeconds(30)).toContain("秒");
    expect(formatSeconds(600)).toBe("10 分钟");
    expect(formatSeconds(220.7)).toBe("3 分钟 40 秒");
    expect(formatSeconds(7200)).toContain("小时");
  });
});

describe("the climb screen renders", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("shows the operation ladder, the current rung and the machine button", () => {
    // bootGame() starts timers and probes the leaderboard; neither is wanted here
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    const host = document.createElement("div");
    document.body.appendChild(host);
    const dispose = render(() => App(), host);
    const text = host.textContent ?? "";
    expect(text).toContain("INFINITY://terminal");
    expect(text).toContain("运算阶梯");
    expect(text).toContain("加法");
    expect(text).toContain("自动部署");
    expect(text).toContain("一键增产");
    expect(text).not.toContain("首通");
    const automation = host.querySelector<HTMLButtonElement>(".auto-switch")!;
    expect(automation.getAttribute("aria-checked")).toBe("true");
    automation.click();
    expect(host.textContent).toContain("部署机器");
    expect(automation.getAttribute("aria-checked")).toBe("false");
    automation.click();
    // every rung of the ladder is listed somewhere on the page
    for (const r of CLIMB_RUNGS) expect(text).toContain(r.name);

    const shopTab = Array.from(host.querySelectorAll("button")).find((button) => button.textContent === "商店");
    expect(shopTab).toBeDefined();
    shopTab!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const shopText = host.textContent ?? "";
    expect(shopText).toContain("实际 +");
    expect(shopText).toContain("每次点击");
    const press = (label: string) => {
      const found = Array.from(host.querySelectorAll("button")).find(el =>
        el.getAttribute("aria-label") === label || el.textContent?.trim() === label);
      expect(found, label).toBeDefined();
      found!.click();
    };
    press("×10");
    expect(host.querySelector(".shop-info button")?.getAttribute("aria-label")).toContain("10台");
    press("小游戏");
    expect(host.textContent).toContain("可选奖励");
    expect(host.querySelector(".auto-switch")).toBeNull();
    press("+ 1");
    press("+ 1");
    expect(host.querySelector(".feedback")?.textContent).toContain("无法到达");
    press("撤销");
    press("提示");
    expect(host.querySelector(".suggested")?.getAttribute("aria-label")).toBe("+ 4");
    press("重试");
    for (let i = 0; i < 3; i++) press("+ 3");
    expect(host.querySelector(".feedback")?.textContent).toContain("首通成功");
    expect(host.querySelector(".book-stats")?.textContent).toContain("+1%");
    const toggle = host.querySelector<HTMLButtonElement>(".review-toggle")!;
    expect(toggle.textContent).toContain("4 种解法");
    toggle.click();
    const review = () => Array.from(host.querySelectorAll(".solution-review li"), el => el.textContent);
    const own = ["1 + 3 = 4", "4 + 3 = 7", "7 + 3 = 10"];
    expect(review()).toEqual(own);
    const budget = host.querySelector(".balance")?.textContent;
    press("换一种解法");
    expect(review()).not.toEqual(own);
    press("换一种解法");
    press("换一种解法");
    press("看我的解法");
    expect(review()).toEqual(own);
    expect(host.querySelector(".balance")?.textContent).toBe(budget);
    expect(host.querySelector(".book-stats")?.textContent).toContain("+1%");
    press("下一道未解题");
    expect(host.querySelector(".solution-review")).toBeNull();
    expect(host.querySelector("h1")?.textContent).toBe("补足差值");
    press("运算");
    expect(host.textContent).not.toContain("补足差值");
    expect(host.querySelector(".auto-switch")?.getAttribute("aria-checked")).toBe("true");
    const position = host.querySelector(".alpha")?.textContent;
    press("阶梯");
    const rungs = host.querySelectorAll<HTMLButtonElement>("button.ladder-rung");
    expect(rungs.length).toBe(CLIMB_RUNGS.length);
    rungs[11]!.click();
    expect(host.querySelector(".rung-preview output")?.textContent).toBe("ω↑↑2");
    const sample = host.querySelector<HTMLInputElement>(".rung-preview input")!;
    sample.value = "40";
    sample.dispatchEvent(new Event("input", { bubbles: true }));
    expect(host.querySelector(".rung-preview output")?.textContent).toBe("ω↑↑42");
    expect(host.querySelector(".alpha")?.textContent).toBe(position);
    rungs[0]!.click();
    expect(host.querySelectorAll(".rung-preview")).toHaveLength(1);
    expect(host.querySelector(".rung-preview")?.textContent).toContain("满载 +8/s");
    press("图鉴");
    const results = () => Array.from(host.querySelectorAll(".lab-results output"), node => node.textContent);
    expect(results()).toEqual(["1 + ω = ω", "ω + 1 = ω + 1"]);
    press("交换左右两项");
    expect(results()).toEqual(["ω + 1 = ω + 1", "1 + ω = ω"]);
    const select = host.querySelectorAll<HTMLSelectElement>(".lab-controls select");
    expect(Array.from(select, el => el.value)).toEqual(["3", "0"]);
    select[1]!.value = "1";
    select[1]!.dispatchEvent(new Event("change", { bubbles: true }));
    press("乘法");
    expect(results()).toEqual(["ω · 2 = ω·2", "2 · ω = ω"]);
    const search = host.querySelector<HTMLInputElement>(".codex-index input")!;
    search.value = "Γ₀";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    search.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(host.querySelector(".codex-text h2")?.textContent).toContain("Γ₀");
    expect(results()).toEqual(["ω · 2 = ω·2", "2 · ω = ω"]);
    expect(host.querySelector(".alpha")?.textContent).toBe(position);
    dispose();
  });
});
