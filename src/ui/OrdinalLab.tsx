import { createMemo, createSignal, For, Show } from "solid-js";
import { ONE, OMEGA, add, compareHead, fromNumber, isNatural, mul, type Ord } from "../core/ordinal/ordinal";
import { formatOrd } from "../core/ordinal/format";

const twiceOmega = mul(OMEGA, fromNumber(2));
const omegaSquared = mul(OMEGA, OMEGA);
const choices: Ord[] = [ONE, fromNumber(2), fromNumber(3), OMEGA, add(OMEGA, ONE),
  add(OMEGA, fromNumber(2)), twiceOmega, omegaSquared];
const label = (v: Ord) => v.length > 1 || v === twiceOmega ? "(" + formatOrd(v) + ")" : formatOrd(v);

function explain(a: Ord, b: Ord, product: boolean) {
  if (isNatural(a) && isNatural(b)) return "两边都是有限序数，按自然数的规则计算，交换次序结果相同。";
  if (!product) {
    const tail = a.filter(t => compareHead(t.head, b[0]!.head) < 0);
    if (tail.length) return "右边的 " + formatOrd(b.slice(0, 1)) + " 吸收了左边的 " + formatOrd(tail) + "。低阶项放在高阶项之后才会保留。";
    if (isNatural(b)) return "把 " + formatOrd(b) + " 个点接在原来的序列末尾，这些点都会保留。";
    return "按顺序连接两段序列。相邻的同阶项可以合并，较高阶的左项会保留。";
  }
  if (isNatural(b)) {
    const copies = b[0]!.coef;
    const sum = Array.from({ length: copies }, () => label(a)).join(" + ");
    return "把左边的序列依次摆放 " + copies + " 份，得到 " + sum + "。" +
      (copies > 1 && a.length > 1 ? "后一份开头的 ω 会吸收前一份的有限尾项。" : "");
  }
  if (isNatural(a) && b === OMEGA) return "把有限个点作为一组，连续排出 ω 组。全部点仍能按自然数从头编号，顺序类型是 ω。";
  const limit = formatOrd(mul(a, OMEGA));
  if (b.length > 1) return "先排 ω 份左边的序列，得到 " + limit + "，再在末尾接上 " + formatOrd(b.slice(1)) + " 份。";
  if (b === twiceOmega) return "右边的 ω·2 是两段 ω。每段都排 ω 份左边的序列，得到 " + limit + " + " + limit + "。";
  if (b === omegaSquared) return "右边的 ω^2 是 ω·ω。先排 ω 份左边的序列，得到 " + limit + "，再把这一整段重复 ω 次。";
  return "依次排列 1 份、2 份、3 份……左边的序列。右乘 ω 取这些有限次重复的上确界，首项指数加 1。";
}

/** A read-only experiment: both orders use exactly the arithmetic from the book. */
export default function OrdinalLab() {
  const [operands, setOperands] = createSignal<readonly [number, number]>([0, 3]);
  const [product, setProduct] = createSignal(false);
  const a = () => choices[operands()[0]]!;
  const b = () => choices[operands()[1]]!;
  const compute = (x: Ord, y: Ord) => formatOrd(product() ? mul(x, y) : add(x, y));
  const result = createMemo(() => compute(a(), b()));
  const swapped = createMemo(() => compute(b(), a()));
  const expression = (x: Ord, y: Ord) => label(x) + (product() ? " · " : " + ") + label(y);
  const select = (index: 0 | 1) => (
    <select aria-label={index === 0 ? "左边的序数" : "右边的序数"} value={operands()[index]}
      onChange={e => {
        const v = Number(e.currentTarget.value);
        setOperands(([l, r]) => index === 0 ? [v, r] : [l, v]);
      }}>
      <For each={choices}>{(v, i) => <option value={i()}>{formatOrd(v)}</option>}</For>
    </select>
  );
  return (
    <section class="ordinal-lab" aria-label="序数试算">
      <div class="lab-title"><strong>序数试算</strong>
        <div class="amounts" role="group" aria-label="试算运算">
          <button aria-pressed={!product()} onClick={() => setProduct(false)}>加法</button>
          <button aria-pressed={product()} onClick={() => setProduct(true)}>乘法</button>
        </div>
      </div>
      <div class="lab-controls">
        {select(0)}<span>{product() ? "·" : "+"}</span>{select(1)}
        <button aria-label="交换左右两项" onClick={() => setOperands(([l, r]) => [r, l])}>⇄ <span>交换</span></button>
      </div>
      <div class="lab-results grid-paper" aria-live="polite">
        <output>{expression(a(), b())} = <strong>{result()}</strong></output>
        <output>{expression(b(), a())} = <strong>{swapped()}</strong></output>
      </div>
      <p class="dim"><Show when={result() !== swapped()}><b>交换后结果不同。</b></Show>{explain(a(), b(), product())}</p>
    </section>
  );
}
