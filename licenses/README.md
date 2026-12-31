# 补充许可来源

Windows 打包脚本从本机 Cargo 缓存内的锁定依赖提取 LICENSE、NOTICE 等原文。部分 crate 未附带许可文件，因此在此保留对应版本的上游文本，来源见 `supplemental.json`。升级到未收录版本且缺少许可正文时，打包会失败，需重新核对。

`selectors` 使用 Mozilla 官方 MPL 2.0 正文。生成的通知为所有 MPL 包提供准确版本的源码下载地址，并注明未修改源码。`defmt-parser` 选择 MIT 许可。

WebView2 两份原文取自 NuGet `Microsoft.Web.WebView2` **1.0.3800.47** 的 `LICENSE.txt` 和 `NOTICE.txt`：

https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3800.47/microsoft.web.webview2.1.0.3800.47.nupkg

SDK 版本对应 `webview2-com-sys 0.39.1` 上游绑定生成配置。该包中的 `build/native/x64/WebView2Loader.dll` 与当前 GNU 发行目录中的 DLL 逐字节相同，SHA-256 为 `86545b66cdb0603bc26b626fb9ad610cb6e71f28d468f5ea66df23b03dda96d5`。打包会验证动态加载器的哈希；静态链接构建也保留 SDK 通知。WebView2 Runtime 由用户系统提供，未随目录包分发。

生成文件 `THIRD-PARTY-NOTICES.txt` 随 Windows depot 分发，包含前端、字体、Rust 依赖与 SDK 原文。清单保守包含构建依赖。它用于整理已知依赖通知，发行方仍应在正式发布前核对最终二进制、安装前置依赖和素材的权利信息。
