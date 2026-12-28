/* Codex: the man-page database (data-only; adding entries never touches code). */
export interface CodexEntry {
  id: string;
  title: string;
  aliases: string[];
  text: string;
}

export const CODEX: CodexEntry[] = [
  {
    id: "ordinal",
    title: "序数 (Ordinal)",
    aliases: ["序数", "ordinal", "ord"],
    text: "序数记录良序中位置的先后。把自然数按 0、1、2…… 排好，就得到顺序类型 ω。在整列之后再放一个点，顺序类型变成 ω + 1。",
  },
  {
    id: "omega",
    title: "ω (Omega)",
    aliases: ["omega", "ω", "w"],
    text: "ω 是第一个无穷序数。把 1 放到自然数列前面，仍能依次编号，所以 1 + ω = ω。把 1 放在末尾则多出了最后一个点，所以 ω + 1 > ω。",
  },
  {
    id: "cnf",
    title: "Cantor 范式 (CNF)",
    aliases: ["cnf", "范式", "cantor"],
    text: "把序数写成 ω 的幂的有限和，指数从大到小排列，每项系数都是正整数。这就是康托尔范式。例如 (ω²·3 + ω·4 + 5)·3 = ω²·9 + ω·4 + 5，前两份的低阶项都被后面的 ω² 吸收了。",
  },
  {
    id: "epsilon0",
    title: "ε₀ (Epsilon-Zero)",
    aliases: ["epsilon0", "epsilon-0", "epsilon_0", "ε0", "ε₀", "ep0"],
    text: "从 1 出发，反复计算 x ↦ ω^x，得到 1、ω、ω^ω、ω^(ω^ω)…… 这些有限高指数塔的上确界是 ε₀。它是满足 ω^x = x 的最小序数。",
  },
  {
    id: "hyperoperation",
    title: "超运算 (Hyperoperation)",
    aliases: ["hyperoperation", "超运算", "uparrow", "箭头"],
    text: "加法重复后继运算，乘法重复加法，乘方重复乘法，迭代幂次重复乘方。按本游戏的编号，乘方是第 3 级，双箭头是第 4 级。",
  },
  {
    id: "knuth",
    title: "高德纳上箭头 (Knuth's up-arrow)",
    aliases: ["knuth", "up-arrow", "uparrow-notation", "高德纳", "上箭头"],
    text: "一个上箭头表示乘方，两个表示迭代幂次。记号 a↑^k b 表示在 a 和 b 之间写 k 个上箭头。在本游戏的编号中，k 个箭头对应第 k + 2 级超运算。",
  },
  {
    id: "tetration",
    title: "迭代幂次 (Tetration, ↑↑)",
    aliases: ["tetration", "迭代幂次", "power-tower", "tower"],
    text: "10↑↑n 表示 n 层 10 的指数塔。10↑↑3 = 10^(10^10)，括号从右侧开始结合。推演题里，k 表示箭头数，n 表示右参数。",
  },
  {
    id: "graham",
    title: "葛立恒数 (Graham's number)",
    aliases: ["graham", "葛立恒", "grahams-number", "g64"],
    text: "从 g₁ = 3↑↑↑↑3 开始。在两个 3 之间改用 g₁ 个箭头，得到 g₂。重复这个过程，直到 g₆₄。这就是葛立恒数的常见定义。",
  },
  {
    id: "mutation",
    title: "破级突变 (Notation mutation)",
    aliases: ["mutation", "破级", "突变", "level-up"],
    text: "进度条填满时，读数改用下一种记号。运算阶梯内的机器会适配新一级，抵达 Γ₀ 时再切换为纪元生成器。比如加法结束时计数为 1,800，乘法就从 10·1,800 开始。算力、商店生成器和推演奖励会一直保留。",
  },
  {
    id: "fixedpoint",
    title: "不动点 (Fixed point)",
    aliases: ["fixedpoint", "fixed-point", "不动点"],
    text: "如果 f(x) = x，就称 x 是 f 的不动点。例如 ε₀ 满足 ω^ε₀ = ε₀，所以把 ε₀ 放回指数位置，读数保持不变。",
  },
  {
    id: "fixpointladder",
    title: "不动点层级 φ(k,0)",
    aliases: ["fixpoint-ladder", "不动点层级", "phik0", "epsilon-numbers"],
    text: "从 φ(0,b) = ω^b 出发，每一层枚举所有更低层函数的共同不动点。φ(1,0) = ε₀，φ(2,0) = ζ₀，φ(3,0) = η₀。有限层首项的上确界是 φ(ω,0)。第 13 级使用另一种迭代，从 ε₀ 开始反复应用 F(α) = φ(α,0)，所得序列的上确界为 Γ₀。",
  },
  {
    id: "cofinality",
    title: "Cofinality (共尾性)",
    aliases: ["cofinality", "cofinal", "共尾", "cf"],
    text: "极限序数 α 的共尾性，是在 α 内部无界的一组序数所需的最小基数。比如所有自然数在 ω 中无界，任何有限个自然数都有上界，所以 cf(ω) = ω。游戏用填满系数来模拟抵达极限。",
  },
  {
    id: "axiom",
    title: "公理 (Axiom)",
    aliases: ["axiom", "公理"],
    text: "公理是推理采用的出发点。旧版存档用公理名称记录运行策略。当前策略的产出和阈值倍率属于游戏设定。",
  },
  {
    id: "vl",
    title: "V=L (可构造宇宙)",
    aliases: ["vl", "v=l", "constructible"],
    text: "V=L 表示每个集合都属于可构造宇宙 L。使用这个名称的旧存档会沿用同样的倍率，策略显示为稳态计划。",
  },
  {
    id: "forcing",
    title: "Forcing (力迫法)",
    aliases: ["forcing", "力迫"],
    text: "力迫法是构造集合论模型扩张的方法。使用这个名称的旧存档会沿用同样的倍率，策略显示为速推计划。",
  },
  {
    id: "veblen",
    title: "Veblen 层次 φ(a,b)",
    aliases: ["veblen", "phi", "φ", "二元veblen"],
    text: "φ(0,b) = ω^b。对 a > 0，函数 b ↦ φ(a,b) 依次枚举所有更低层函数的共同不动点。指标 a 也可以是序数，例如 φ(ω,0)。",
  },
  {
    id: "gamma0",
    title: "Γ₀ (Feferman–Schütte)",
    aliases: ["gamma0", "gamma-0", "Γ₀", "feferman"],
    text: "从 a₀ = 0 开始，每次用 aₙ₊₁ = φ(aₙ,0) 更新指标，得到 0、1、ε₀、φ(ε₀,0)…… 这列序数的上确界就是 Γ₀，也就是 a ↦ φ(a,0) 的最小不动点。",
  },
  {
    id: "madore",
    title: "Madore ψ (坍缩函数)",
    aliases: ["madore", "psi", "ψ", "collapse", "坍缩"],
    text: "坍缩函数允许借助大序数作为记号，描述很大的可数序数。不同定义的 ψ 含义会有差别。游戏抵达 Γ₀ 后，从 ψ(Ω^Ω) 开始按预设参数表推进，直到 ψ(Ω^(Ω^(Ω^Ω)))。参数里的 Ω 与全景页的终极目标含义不同。",
  },
  {
    id: "svo",
    title: "SVO (小 Veblen 序数)",
    aliases: ["svo", "small-veblen", "小veblen序数"],
    text: "小 Veblen 序数是把有限多个参数的 Veblen 函数用于构造序数时遇到的一个界限。游戏用 ψ(Ω^(Ω^ω)) 标记这个航点。",
  },
  {
    id: "lvo",
    title: "LVO (大 Veblen 序数)",
    aliases: ["lvo", "large-veblen", "大veblen序数"],
    text: "大 Veblen 序数与进一步推广到超限多个参数的 Veblen 层次有关。游戏将 ψ(Ω^(Ω^Ω)) 设为第二个航点，注意指数里的嵌套位置。",
  },
  {
    id: "bho",
    title: "BHO (巴赫曼-霍华德序数)",
    aliases: ["bho", "bachmann-howard", "巴赫曼霍华德"],
    text: "巴赫曼–霍华德序数是证明论中研究的一个可数序数。比它大的可数序数仍有很多，例如它的后继。游戏在预设的 ψ 路线终点切换到阿列夫纪元。",
  },
  {
    id: "aleph",
    title: "阿列夫层谱 ℵ",
    aliases: ["aleph", "ℵ", "omega1", "ω1", "阿列夫"],
    text: "ℵ₀ 是自然数集的大小，ℵ₁ 是最小的不可数基数。在 ZFC 中，ℵ₁、ℵ₂ 等后继基数是正则的。ℵ_ω 是所有有限指标 ℵₙ 的上确界，共尾性为 ω，所以它是奇异基数。推演题把基数当作初始序数来相加。",
  },
  {
    id: "inaccessible",
    title: "不可达基数与大基数阶梯",
    aliases: ["inaccessible", "不可达", "mahlo", "maho", "weakly-compact", "弱紧致", "huge", "大基数", "κ", "Inacc", "WComp"],
    text: "强不可达基数 κ 是不可数、正则且满足强极限条件的基数，即对任意基数 λ < κ 都有 2^λ < κ。游戏按预设顺序排列对应的纪元。之后的 κ[9]₁ 等记号由游戏生成，方括号内是层级，下标是该层的位置。",
  },
  {
    id: "absolute",
    title: "Ω (绝对无穷)",
    aliases: ["absolute", "absolute-infinity", "绝对无穷", "Ω", "omega-bar"],
    text: "这里用 Ω 标记永远无法抵达的游戏目标。全景中的百分比根据纪元进度计算。数学上，全体序数组成真类，给定任一序数 α，都还有更大的 α + 1。",
  },
];

export function findCodex(term: string): CodexEntry | null {
  const exact = term.trim();
  // Mathematical Ω and ω are distinct even when alphabetic aliases ignore case.
  const exactMatch = CODEX.find(c => c.id === exact || c.aliases.includes(exact));
  if (exactMatch) return exactMatch;
  const t = exact.toLowerCase();
  if (t === "") return null;
  return CODEX.find((c) => c.id === t || c.aliases.some((al) => al.toLowerCase() === t)) ?? null;
}

/** Fold Latin names only. Lowercasing Greek would merge ω and Ω. */
export function searchCodex(query: string): CodexEntry[] {
  const normalize = (text: string) => text.replace(/[A-Z]/g, c => c.toLowerCase());
  const q = normalize(query.trim());
  if (!q) return CODEX;
  const exact = findCodex(query);
  const partial = CODEX.filter(c => c !== exact && [c.id, c.title, ...c.aliases].some(s => normalize(s).includes(q)));
  return exact ? [exact, ...partial] : partial;
}
