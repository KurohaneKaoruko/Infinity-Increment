/* UI-side number formatting (display only — core values stay exact). */
import { bn, type BigNum } from "../core/bignum";

export function formatMoney(d: BigNum | number): string {
  if (typeof d === "number" && !Number.isFinite(d)) return "已封顶";
  const v = typeof d === "number" ? bn(d) : d;
  if (v.lt(1000)) {
    const n = v.toNumber();
    return String(Number(n.toFixed(n < 100 ? 2 : 1)));
  }
  if (v.lt(1e6)) {
    return Math.floor(v.toNumber())
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  const e = Math.floor(v.log10());
  const mantissa = v.div(bn(10).pow(e)).toNumber();
  if (mantissa.toFixed(2) === "10.00") return "1e" + (e + 1);
  const m = mantissa.toFixed(2).replace(/\.?0+$/, "");
  return `${m}e${e}`;
}

export function formatSeconds(sec: number): string {
  if (sec < 60) return `${Math.floor(sec)} 秒`;
  if (sec < 3600) {
    const seconds = Math.floor(sec % 60);
    return Math.floor(sec / 60) + " 分钟" + (seconds ? " " + seconds + " 秒" : "");
  }
  return `${(sec / 3600).toFixed(1)} 小时`;
}

/** Round up so an upcoming purchase never reads as zero seconds away. */
export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds)) return "—";
  const t = Math.max(1, Math.ceil(seconds));
  if (t >= 86400 * 1e6) return formatMoney(t / 86400) + " 天";
  if (t >= 86400) return (t / 86400).toFixed(1) + " 天";
  if (t < 60) return t + " 秒";
  if (t < 3600) return Math.floor(t / 60) + " 分 " + String(t % 60).padStart(2, "0") + " 秒";
  return formatSeconds(t);
}
