# 发行与部署

当前可生成 B 站 Toy 投稿包、网页/PWA 和 Windows x64 可运行目录。所有命令只构建或测试本地产物；平台上传、审核、定价和公开发布需要在对应平台完成。`release/` 和测试截图不进入 Git。

## 通用准备

需要 Node.js 22.22.2+（或 24.15+）、npm 和 Python 3。Windows 原生构建还需要 Rust 1.89+、Windows C/C++ 工具链及 Windows SDK。使用仓库锁文件安装依赖：

```powershell
npm ci
npm run typecheck
npm test -- --maxWorkers=3
npx playwright install chromium --only-shell
```

不要用开发服务器目录投稿。三个生产目标分别输出到 `dist/`、`release/toy/` 和 `release/desktop/`，不会互相覆盖。

## B 站 Toy

```powershell
npm run build:toy
npm run check:toy
npm run test:toy
npm run art
npm run art:check
```

投稿时分别选择：

| 项目 | 本地文件 | 说明 |
| --- | --- | --- |
| 游戏包 | `release/infinity-toy.zip` | ZIP 根目录只有 `index.html`，解压后入口小于 1 MB |
| 封面 | `release/toy-media/poster.jpg` | 1200×900，4:3 |
| 图标 | `release/toy-media/icon.png` | 256×256 |
| 名称与简介 | [中文商店文案](STORE.zh-CN.md) | Toy 简介可直接作为草稿 |

建议 slug 为 `infinity-increment`，首次创建前确认是否已有同名作品；更新已有作品时沿用原 slug。不要把封面、图标、测试文件或配置文件塞进投稿 ZIP。

打开 [Toy 创作者页面](https://www.bilibili.com/toy/)，上传包体和素材，先查看平台预览。检查手机竖屏和桌面端的自动部署、切页、专注视图、设置与刷新续玩，再按平台流程提交审核。以投稿页面和 [B 站官方 Toy 仓库](https://github.com/bilibili/toy) 的最新要求为准。

Toy 构建的行为：

- 所有脚本、样式、字体和图形内嵌，使用子目录相对入口，不产生额外网络请求。
- 关闭 PWA 注册、排行榜探测、昵称、图鉴搜索输入及存档码导入导出。
- 保留自动挂机、商店、数学图鉴、序数试算、奖励小游戏、主题和显示设置。
- 使用独立本地存档键，未接入平台 SDK 或云存档。更换设备、浏览器或清除站点数据会失去进度；存储被宿主禁用时显示临时游玩提示。

`test:toy` 覆盖 iframe 子路径、触摸、受限存储、刷新、35 组页面布局、离线跨纪元及无额外请求。平台预览中的存储权限仍需实测。

## Windows x64 / Steam depot

```powershell
npm run build:steam
npm run check:steam
npm run test:steam
npm run screenshots:steam
```

默认使用本机 Rust 工具链。仅当机器已安装 GNU 工具链而缺少 MSVC linker 时，可先设置：

```powershell
$env:RUSTUP_TOOLCHAIN="stable-x86_64-pc-windows-gnu"
npm run build:steam
```

Steam depot 内容根目录为 `release/steam/windows/`，启动程序为 `infinity.exe`，工作目录为 depot 根目录。GNU 构建需要同目录下的 `WebView2Loader.dll`；构建脚本按实际二进制依赖决定是否包含它。随包保留 `THIRD-PARTY-NOTICES.txt`，包含前端、字体、Rust 依赖与 WebView2 SDK 许可原文，来源见 [许可说明](../licenses/README.md)。生成过程使用已安装的锁定依赖，不联网抓取许可；新增依赖缺少许可正文时打包会失败。`release/steam/windows-manifest.json` 记录版本、文件大小和 SHA-256，位于 depot 外，供交付校验。

只有在前端和原生代码均未修改、仅更新随包通知时，才可运行 `node scripts/build-steam.mjs --stage-only` 复用已构建的 EXE。仍需选择与该 EXE 相同的 Rust 工具链，再运行 `npm run check:steam`。

运行需要 Microsoft Edge WebView2 Runtime。`WebView2Loader.dll` 是加载器，不能替代 Runtime。当前目录包未捆绑 Runtime 安装器；发行前应按 [Microsoft 的 WebView2 分发说明](https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution) 配置安装前置依赖，并在干净的 Windows 机器上验证。Tauri 安装包可使用 `npm run desktop:build` 单独构建；不等同于本项目验证过的 Steam 目录包。

存档位置：

```text
%APPDATA%\app.infinity.terminal\saves\save.json
%APPDATA%\app.infinity.terminal\saves\save.backup.json
```

文件与应用缓存优先读取较新的有效存档。写入串行执行，主档损坏时尝试备份，退出前等待写入；文件和缓存均写入失败时先提供可复制的存档码。不要把玩家存档、`game.lock`、测试档案或 `steam_appid.txt` 放入 depot。

`test:steam` 使用隔离的 APPDATA 和 WebView2 配置，不打开玩家真实存档。覆盖正常启动、重复启动退出、文件保存、坏档恢复、离线推进、全屏、写入失败、重试和退出备份。

## 商店与库素材

`npm run art` 生成原创参数曲线与标题，使用项目内附 JuliaMono；`npm run art:check` 校验文件格式和尺寸。

| 用途 | 路径 | 尺寸 |
| --- | --- | --- |
| 商店头图 | `release/steam/store/header.png` | 920×430 |
| 小型胶囊 | `release/steam/store/small.png` | 462×174 |
| 主胶囊 | `release/steam/store/main.png` | 1232×706 |
| 竖版胶囊 | `release/steam/store/vertical.png` | 748×896 |
| 库胶囊 | `release/steam/library/capsule.png` | 600×900 |
| 库头图 | `release/steam/library/header.png` | 920×430 |
| 库背景 | `release/steam/library/hero.png` | 3840×1240，无文字 |
| 库标志 | `release/steam/library/logo.png` | 1280×400，透明底 |
| 社区图标 | `release/steam/icons/community.jpg` | 184×184 |
| 客户端图标 | `release/steam/icons/client.png` | 256×256 |

`npm run screenshots:steam` 通过真实 Windows WebView2 版采集 6 张 1920×1080 游戏截图，位于 `release/steam/screenshots/`。脚本以加速时钟触发真实离线结算，通过游戏界面操作，不注入假进度或改写页面样式。`capture.json` 记录采集方式，供内部核对，不作为商店图片上传。只上传 PNG 游戏画面，不上传存档故障测试截图。

上传前对照 [Steam 商店图形素材](https://partner.steamgames.com/doc/store/assets/standard)、[库素材](https://partner.steamgames.com/doc/store/assets/libraryassets) 和 [图标](https://partner.steamgames.com/doc/store/assets/community) 的当前规范。商店文字见 [中文草稿](STORE.zh-CN.md)。

## Steamworks 发行前待办

本地构建成功不代表已获平台审核。以下事项仍需发行账号与平台配置：

- 创建应用和 Windows depot，设置真实 AppID、DepotID、启动项和内部测试分支，通过 Steam 客户端测试首次安装、更新和卸载。
- 配置并验证 WebView2 首次运行依赖；在无开发环境的目标 Windows 上验证运行。当前仅 Windows x64 做过原生测试。
- 测量最低配置、磁盘需求及长时间挂机资源占用，再填写系统要求；定价、支持联系、版权主体、问卷及发布日期由发行方确定。
- 检查随包许可、字体许可及所有发行素材的权利信息。
- Steam 成就、统计、云存档和 Steam Deck 兼容均未配置或验证，商店中不要勾选这些功能。可先以本地存档单人游戏提交。
- 若配置 Steam Auto-Cloud，应针对两个 JSON 存档文件设置规则并测试跨设备冲突；排除临时文件、锁文件和 WebView2 缓存。
- 确认商店与构建审核要求完成后，按 Steamworks 流程提交审核与发布。

## 网页 / PWA

```powershell
npm run build
```

将整个 `dist/` 上传到静态站点，保留 `sw.js`、清单与图标。PWA 需要 HTTPS 或 localhost；先联网打开完成缓存，之后可离线启动。API 不进入离线缓存。直接双击 `dist/index.html` 也能游玩，但不注册 PWA。带排行榜的 Node / Cloudflare 部署方式见项目 README。
