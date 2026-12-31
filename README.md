# INFINITY // terminal

从 0 开始的数学挂机增量游戏。机器从加法算起，逐级走向乘法、幂塔、ω、Γ₀ 和无尽纪元。**新档打开就能挂机**，全程都可以跳过答题、点击和商店。

## 开始游戏

双击构建后的 `dist/index.html` 即可离线游玩，也可以运行下方的开发命令。

1. **挂机** · 新档每秒自动获得 1 算力，约 6 秒后自动部署第一台机器。首级最多 8 台。预算够了自动补满，进度满了就换级，已有机器自动适配下一级。倒计时已计入后续自动补机。
2. **增产** · 想加快积累时，可以点「手动计算」或「一键增产」。一键增产最多花当前余额的一半购买算力生成器，按钮显示费用和每秒增量。如果预计会推迟下一台机器自动部署，按钮会暂时停用。商店升级和剩余算力跨级保留。
3. **继续放置** · 进入 Γ₀ 后，基础产出随纪元起步而提升。每个梯级自动购买一台推进主线的生成器。跨纪元沿用当前运行策略。默认使用基础规则，进入纪元后可以在运算页更改。切换页面、玩小游戏和关闭游戏都不需要暂停挂机。

在运算页关闭「自动部署」即可自行购买机器，已有机器照常工作。商店的「自动采购生成器」默认关闭。打开后，游戏会留足下一台主线机器的预算，再用余款按回本速度选购商店生成器。关闭自动部署时，自动采购也会暂停。旧档沿用已保存的设置。更早且未记录开关的存档保持手动模式，可随时开启自动部署。

## 可选工具

- **商店**支持按 1 台、10 台或最大数量购买。回本时间按整批价格除以每秒实际增产估算，计入相邻档加成。金色标出当前买得起且回本最快的选项。
- 商店底部折叠的**组合试算**与「一键增产」使用同一策略。默认预算为余额的 50%，单台回本上限 10 分钟。每次挑选预算内回本最快的一台，再重新计算相邻档加成。这是贪心策略，不保证全局最优。组合试算锁定预览清单，确认购买才会扣款，预算或存量不符时需重新试算。
- **阶梯**可预览 13 级运算，拖动滑块查看记号的变化。**图鉴**可查找数学词条，「序数试算」能同时展示两种顺序的加法或乘法。例如 2·ω = ω，而 ω·2 > ω。试算不会消耗算力或改变主线。

按 Z 可以切换专注挂机视图，查看当前记号、产出和突破倒计时。专注视图沿用当前自动部署设置。设置里可以放大文字、减少动态效果、立即保存和查看第三方许可。支持全屏的浏览器和 Windows 版可按 F 切换全屏，按 Esc 退出。输入框和弹窗内不会触发游戏快捷键。

## 可选奖励小游戏

小游戏页从开局就能进入，章节题目随主线逐步开放。主线独立解锁所有运算和纪元。

**章节推演**有 16 章，每章 3 题，随着主线自动开放。用给定运算在步数内得到目标值。例如「凑成十」可以从 1 开始，连续三次加 3。按数字键 1–4 选择运算，按退格键撤销。「提示」会标出一条最短路线的下一步。切换页面或刷新保留当前步骤，切换题目会清空步骤。

每题首次完成时，获得当前 30 秒的算力产出，主线推进速度永久增加 1 个百分点。全部 48 题共计 +48%，包括后续纪元。重复练习不再发奖，使用提示不影响首通奖励。

通关后展开**解题回顾**，可以查看自己的步骤和本章原理。用下拉框直接选一条最短路线，或按「换一种解法」逐条对照。当前题册共有 135 条最短路线，按使用的按键序列区分。超运算题只展示参数对 `(k, n)` 的变化。每题最近一次通关的解法会随存档保留，再次选中已完成的题目即可回顾。旧档未记录解法时会标明「参考解法」。查看解法不改变当前步骤，也不会再次领奖。

**数列接力**按提示找出第六项，选项上方的柱形图可以预览答案。等差、等比、二阶差分、双项递推、交替递增和线性递推六种题型轮流出现，每题都给出解法。答对一次可储存 30 秒双倍推进，最多 120 秒。答错会中断连对纪录，保留已存时间。加速只在主线实际推进时消耗，离线推进也会用掉时间。双倍速度与题册加成相乘，不直接翻倍算力产出。

**脉冲**在小游戏页的折叠区，可直接使用。两种奖励共用充能，每 45 秒恢复一次，最多储存 3 次，离线也会充能。可以让已部署的机器立即推进最多 12 秒，或领取当前 15 秒的算力产出。推进脉冲抵达下一检查点即停止，只推进主线进度。

## 存档与离线结算

- 浏览器每 15 秒自动保存一次，切到后台和关键进度变化时也会保存。存档保存在当前浏览器的本地存储中。用「导出」复制存档码可以跨设备转移进度。导入成功会替换当前进度，并从导入时重新计时。导入无效代码会保留原进度。
- 如果主档损坏，游戏会尝试恢复上一份可用备份。若浏览器禁止存储或空间不足，界面会提示临时游玩。此时请在关闭或刷新前导出存档码。
- 旧版 v3 存档可直接读取。没有推演记录的旧档从当前章节开始，已开放的早期章节可以随时补做。
- Windows 版还会写入 `%APPDATA%\app.infinity.terminal\saves\save.json` 和滚动备份 `save.backup.json`。启动时读取文件和应用缓存中较新的有效存档，退出前等待写入完成。写入失败会在界面提示，两处都不能保存时，退出前可复制存档码。
- Toy 版使用独立的本地存档，未接入平台云存档，也不提供存档码输入和导出。清除 B 站站点数据、更换浏览器或设备可能丢失进度。
- 离线算力和主线进度都最多结算 **24 小时**。算力按各阶段产出的 **50%** 结算，已有机器按正常速度推进。自动部署和已开启的自动采购按当时的余额和原价购买机器。回到游戏时摘要列出收入、开销、突破和跨纪元次数，无需点击领取。
- 页面在前台时，短暂卡顿会按实际经过的时间补算。切到后台或计时器停顿满 15 秒时，按离线规则结算。返回后台标签页时，如果同一浏览器的其他页面保存了更新的进度，会先接续新存档，再补算剩余时间。
- 手动模式会在纪元之墙等待确认运行策略，期间仍累积算力。策略设置可预览产出、等钱时间和当前梯级耗时。稳态计划将产出和手动算力乘以 5，系数阈值翻倍。速推计划将产出和手动算力乘以 2，系数阈值减半。

## 开发

```bash
npm ci
npm run dev      # 开发服务器
npm test         # vitest(含 fast-check 性质测试)
npm run typecheck
npm run build    # 产出单 HTML(dist/index.html),双击即玩
```

> **Windows 注意**:若在 Git Bash / MSYS 里跑 `npm test` 报
> `Cannot read properties of undefined (reading 'config')`,这是盘符大小写导致的
> Node 模块重复加载(shell 的 cwd 是小写 `d:\`,npm 的 bin shim 经 `cygpath -w`
> 转成大写 `D:\`)。在 PowerShell / CMD 里跑测试即可,或 `cd D:/<项目路径>` 后再跑。

## Web 部署

同一份构建支持两种形态,玩家数据始终默认留在浏览器(localStorage)。

**形态 A · 纯静态托管**(数据全在用户浏览器,无任何后端):

```bash
npm run build   # 产出 dist/(单 HTML + manifest + sw + icons)
# 把 dist/ 丢到任意静态托管:GitHub Pages / Netlify / Vercel / nginx / OSS
```

**形态 B · 服务器部署**(同上游览,额外提供排行榜):

```bash
npm start                     # = npm run build && npm run serve
# 或手动:PORT=8787 DATA_DIR=./server/data node server/index.mjs
```

服务器(`server/`,零 npm 依赖,`node:http` 裸写)一个进程做两件事:托管
`dist/` 静态文件 + 提供 `/api/leaderboard`。环境变量:`PORT`(默认 8787)、
`HOST`(默认 0.0.0.0)、`DIST_DIR`、`DATA_DIR`(排行榜 JSON 存储目录)。

排行榜设计:

- **无账号、荣誉制**:进度凭据 = 浏览器本地 device id + 自选称号,按 device
  只保留每个人的历史最佳(rank 大者胜,平局比转生数)
- **提交内容**:`{ 称号, 纪元, rank(序数量级,十进制字符串), α 表示, 转生数 }`
  ——不含存档,不包含任何可重放进别人浏览器的数据
- **服务端兜底**:字段强校验(秩为纯数字串、era/transcends 范围、称号
  ≤24 字、α ≤48 字符)、按 IP 限流(60s 内 6 次、最小间隔 3s)、表上限 2000 行
- **静态托管下自动隐身**:页面加载时探测 `/api/leaderboard`,404/超时即隐藏
  整个排行榜面板,游戏行为与静态版完全一致
- ServiceWorker 已配置为**不缓存** `/api/` 请求
- 想改排行榜存储/排序/限制:改 `server/leaderboard-core.mjs`(纯逻辑,Node
  服务器与 Cloudflare Function 共用,由 `server/leaderboard-core.test.mjs`
  覆盖,`server/pages-function.test.ts` 锁定 CF 侧行为与核心语义一致)

**形态 A+ · Cloudflare**(静态托管 + 无需自建服务器的排行榜):

排行榜跑在 Cloudflare Workers + Workers KV 上,与 Node 服务器共用同一个核心
(`server/leaderboard-core.mjs`)。静态资源作为 Worker assets 挂载,API 与游戏
同域,无跨域问题。

**推荐 · Workers**(参数全在 `wrangler.jsonc`,dashboard 零操作):

```bash
npm run worker:deploy        # = vite build && wrangler deploy
```

KV namespace **不需要预先创建、也不需要写 id**:配置里只声明 binding,`wrangler deploy`
会走[自动供给](https://developers.cloudflare.com/workers/wrangler/configuration/#automatic-provisioning)
自动创建 namespace。本地 CLI 部署会把真实 id 写回 `wrangler.jsonc`;而 Git 构建
(dashboard 部署)创建的 namespace,id 只存在于 dashboard、**不会写回仓库**——
所以仓库里可以完全没有 id。

`wrangler.jsonc` 字段:

| 字段 | 值 | 说明 |
|---|---|---|
| `name` | `infinity-increment` | Worker 名,部署后 `<name>.<你的子域>.workers.dev` |
| `main` | `worker/index.ts` | 入口:命中 `/api/leaderboard` 走共享 handler,其余回退 `index.html` |
| `compatibility_date` | 日期 | Workers 运行时兼容日期 |
| `kv_namespaces[0].binding` | `LEADERBOARD` | 代码里 `env.LEADERBOARD` 只认这个名字 |
| `kv_namespaces[0].id` | *省略* | 留空即自动供给;本地部署后 wrangler 会把真实 id 写回本文件 |
| `assets.directory` | `dist` | Vite 产物;静态文件由运行时先行匹配,未命中的才进 Worker |

> 注意:绑定的唯一来源是 `wrangler.jsonc`——官方明确建议"用 wrangler 就不要在
> dashboard 改 Worker 配置";dashboard 里手动加的绑定在下次部署时会被覆盖
> (新版 wrangler 会先警告并提示写回本地配置)。

请求流:静态文件由 assets 层直接响应;未命中文件的请求进 Worker——
`/api/leaderboard` 走排行榜 handler(响应头已带 `no-store`),其他路径回退
`index.html`(单文件游戏,不需要 `_redirects` 通配回退),兜底 HTML 也强制
`no-store`。注意 `_headers` 是 Pages 专属,Workers 的 assets 层不解析它;
Workers 上要给图标等静态资源加缓存头,用 dashboard 的 Cache Rules。

**备选 · Pages**(dashboard 点绑定,`functions/` 路由约定):

```bash
npm run pages:deploy     # Direct Upload:build + functions/ 复制进 dist/ + 部署
```

Git 连接模式不用复制,Cloudflare 直接从仓库根读 `functions/`。Pages 的 KV 绑定
只能 dashboard 配(项目 → Settings → Functions → KV namespace bindings,变量名
`LEADERBOARD`);未绑定时 `POST` 返回 503、`GET` 返回空榜,前端照常隐身,不会
白屏。注意 Pages 路线**不要**加 `_redirects` 的 SPA 通配回退,否则静态探测会
拿到 200 HTML 而误判服务器存在。

两条 Cloudflare 路径共用同一份 handler(`functions/api/leaderboard.ts`:
`handleGet`/`handlePost` 请求级实现,`onRequestGet`/`onRequestPost` 是 Pages
适配器),榜单以单个 KV key(`board`)读改写,接受最终一致性下并发丢一次提交的
风险(荣誉制 + 提交低频);body 上限 4KB(超限 413)、非法体 400,其余校验规则与
Node 服务器逐条一致。KV 免费额度 1k 写/天、10 万读/天,荣誉制场景足够,真超了
再换 D1。

## B 站 Toy 与 Windows 发行

三种目标分别构建，不会互相覆盖产物。

| 目标 | 命令 | 产物 |
| --- | --- | --- |
| 网页与 PWA | `npm run build` | `dist/`，入口可直接双击 |
| B 站 Toy | `npm run build:toy` | `release/infinity-toy.zip` |
| Windows x64 | `npm run build:steam` | `release/steam/windows/` |

Toy 使用相对入口和内嵌资源，ZIP 根目录只有 `index.html`。这一路径不注册 PWA、不探测排行榜、没有外部请求。自由文本输入在 Toy 中关闭，保留挂机、商店、图鉴选择、序数试算和奖励小游戏。需要 Python 3 打包，`npm run check:toy` 校验入口大小、资源引用和包内容。

Windows 版使用 Tauri 2，`infinity.exe`、构建需要的 `WebView2Loader.dll` 和 `THIRD-PARTY-NOTICES.txt` 一起放入 depot。文件 SHA-256 清单位于 `release/steam/windows-manifest.json`。构建需要 Rust 1.89 或更新版本以及 Windows C/C++ 工具链，运行需要 Microsoft Edge WebView2 Runtime。此命令生成可运行目录，不上传 Steam，也不生成安装器。当前只有 Windows x64 已进行原生验证。

```powershell
npm run build:steam
npm run check:steam
# 本机没有 MSVC linker 时，使用已经安装的 GNU 工具链
$env:RUSTUP_TOOLCHAIN="stable-x86_64-pc-windows-gnu"
npm run build:steam
```

`npm run desktop:dev` 启动原生开发窗口。`npm run desktop:build` 通过 Tauri CLI 构建当前系统的安装包，需要该系统对应的打包工具。

原创投稿素材和 Steam 商店素材可以复现生成。浏览器测试和素材生成使用已锁定版本的 Playwright。

```bash
npx playwright install chromium --only-shell
npm run art
npm run art:check
npm run test:toy
npm run test:steam         # Windows，先完成 build:steam
npm run screenshots:steam  # 另采集 Windows 版 1920×1080 实机截图
```

B 站封面在 `release/toy-media/poster.jpg`，图标在 `release/toy-media/icon.png`。两者单独上传，不放进投稿 ZIP。Steam 素材在 `release/steam/store/`、`library/`、`icons/` 和 `screenshots/`。详细步骤与平台尚需配置的事项见 [发行说明](docs/RELEASING.md)，中文商店文案见 [商店页面草稿](docs/STORE.zh-CN.md)。

## 移动端与 PWA

**移动端(Capacitor)** —— `capacitor.config.ts` 指向 `dist`;原生图标/启动图
素材在 `resources/`,先合成为各平台资源:

```bash
npm run mobile:assets   # 由 resources/ 生成 android/ ios 图标与启动图
npx cap add android     # 或 ios
npm run mobile:sync     # 复制 dist + 同步插件
npm run mobile:open:android
```

**PWA** 在 HTTPS 或本机开发地址的生产构建中自动注册。首次联网打开并完成缓存后，断网或服务器返回 5xx 时仍可从游戏目录或 `index.html` 启动。联网启动优先读取新版本。缓存按安装目录隔离，仅覆盖启动页、清单和游戏图标，排行榜始终走网络。直接双击 HTML 或在 Tauri、Capacitor 壳内运行时不注册 Service Worker。

图标全部由 `scripts/gen-icons.py` 生成(纯标准库,无第三方依赖):

```bash
npm run icons           # 重新生成 src-tauri/icons、public/、resources/ 全套
npm run icons:check     # 只校验存在性
```

## 玩法:运算阶梯 → 纪元链

运算阶梯用 `(级号, 进度)` 记录位置。数值记号由这对参数推导，即使是 `10↑↑↑↑1000` 这样的数也能精确记录参数。

```
第 1–8 级   有限超运算(基 10)
   运算    +      ×       ^       ↑↑       ↑↑↑      ↑↑↑↑     ↑↑↑↑↑     箭头层数
   读数    n      10·n    10^n    10↑↑n    10↑↑↑n   10↑↑↑↑n  10↑↑↑↑↑n  10↑^k 3
   ── 破级 ──  完成第 8 级后，游戏跳到第一个无限序数 ω
第 9–13 级  序数路线
   读数    ω+n    ω·n     ω^n     ω↑↑n     Fⁿ(ε₀)
   检查点  ω·2 → ω² → ω^ω → ε₀ → Γ₀
   ── 破级 ──  抵达 Γ₀ 后进入纪元链
纪元 II–IV+  坍缩函数 ψ → 阿列夫 ℵ → 大基数无尽阶梯
```

- 运算阶梯内破级后，已部署的机器会自动适配下一种运算，台数沿用至新一级的上限。抵达 Γ₀ 时切换为纪元生成器。能延续计数的梯级会沿用原来的参数，例如加法数到 1,800 后，乘法从 `10·1,800` 开始。进度条上方显示当前记号的参数，百分比表示本级新增进度的完成比例。
- 有限高的 ω 幂塔的上确界是 ε₀，满足 `ω^ε₀ = ε₀`。第 13 级从 ε₀ 开始反复应用 Veblen 映射 `F(α) = φ(α,0)`。所得序列的上确界是 Γ₀。游戏展示有限项后，以破级表示取上确界。
- 纪元生成器按序数加法推动首项系数。当前梯级达到阈值后会进入下一梯级，旧生成器继续贡献低阶项。跨墙时重置纪元生成器，转生次数增加 1。转生倍率为 `1 + 2 × 转生次数`。
- **按目标用时批量部署**默认折叠。展开后可以选择 60 秒、10 秒或 1 秒，游戏会按剩余系数、已部署台数、运行策略和加速计算还需几台及总价。点击部署或加购按钮才会按当前报价购买。收起或跨入新梯级后恢复「单台」。自动部署只买首台。
- **纪元序列**可以预览当前纪元的各个梯级。点击编号或「下一航点」查看记号、首台价格、收敛阈值和下一站。方向键移动，Home 和 End 跳至两端，Esc 收起预览。预览不会改变部署目标。
- 纪元链选取了一系列游戏里程碑。ψ 路线在 `ψ(Ω^(Ω^(Ω^Ω)))` 结束，随后进入阿列夫纪元。ψ 样本、后续基数层级和运行策略均采用游戏设定。

平衡常量全部集中在 `src/core/game/ops.ts` 顶部与 `src/core/game/config.ts`;
节奏由 `src/core/game/sim.test.ts` 的贪心策略模拟守护。

## 序数引擎(src/core/ordinal)

引擎用不可变的规范形项列表表示序数。在 [0, ε₀) 内使用 Cantor 范式（CNF）运算。更高的游戏阶段使用扩展的符号项，按游戏约定比较和显示。

```ts
import { ZERO, ONE, OMEGA, add, mul, pow, compare, fromNumber } from "./core/ordinal/ordinal";
import { formatOrd } from "./core/ordinal/format";

const a = add(mul(mul(OMEGA, OMEGA), fromNumber(3)), fromNumber(5)); // ω^2·3 + 5
formatOrd(a);                                    // "ω^2·3 + 5"
compare(add(fromNumber(1), OMEGA), OMEGA);       // 0 —— 1 + ω = ω(左吸收)
compare(mul(fromNumber(2), OMEGA), OMEGA);       // 0 —— 2·ω = ω
compare(mul(OMEGA, fromNumber(2)), OMEGA);       // 1 —— ω·2 > ω

const r = pow(OMEGA, OMEGA);                     // ω^ω
if (r.ok) formatOrd(r.value);                    // "ω^ω"
// 结果超出引擎的实际嵌套预算(玩法上的 ε₀ 墙)时:
// r = { ok: false, reason: { kind: "out_of_range" } }
```

约定:

- **规范形由构造保证**:`add` / `mul` / `pow` / `canonicalize` 的输出永远是规范 CNF,同一序数只有一种表示
- **加法与乘法不可交换**:左吸收(`1+ω=ω`)是玩法核心,不是 bug
- **`pow` 返回 `OrdResult`**:在接近 ε₀(嵌套深度超过 `DEPTH_LIMIT`)时返回 `out_of_range` 信号,永不产生非法值
- **序列化无损**:`toJSON` / `fromJSON`(见 `serialize.ts`),存档直接可用
- **数学定律即测试预言**:`property.test.ts` 用 fast-check 验证结合律、吸收律、分配律、指数律、全序性与规范形唯一性

## 架构纪律

- `src/core` 零平台依赖(无 DOM / localStorage / window),为将来桌面壳(Steam)保持可移植
- 平台服务(存储等)一律走接口,见 `src/core/platform`
- 货币/基数侧的大数统一从 `src/core/bignum.ts` 引入(break_infinity.js 的唯一入口)
