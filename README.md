# 阅笺 YueJian Reader

[English](README.en.md) · 简体中文

> 把 PDF 论文、EPUB 电子书、Markdown 笔记与随手下载的文本文件放进同一个安静的阅读空间。

本地优先的桌面阅读器：Rust + Tauri 2 外壳、pdf.js 渲染 PDF、foliate-js 排版电子书、comrak 渲染 Markdown、encoding_rs 解码纯文本。无账号、无云同步、无遥测，所有文档与阅读记录都留在本机。

[![License: MIT](https://img.shields.io/badge/license-MIT-b23a2b.svg)](LICENSE)
[![Tauri](https://img.shields.io/badge/Tauri-2.x-24c8db.svg)](https://tauri.app)
[![Rust](https://img.shields.io/badge/Rust-1.77%2B-000000.svg)](https://www.rust-lang.org)
[![Release](https://img.shields.io/github/v/release/biashz/yuejian)](https://github.com/biashz/yuejian/releases)
[![官网](https://img.shields.io/badge/website-yuejian-reader.vercel.app-b23a2b.svg)](https://yuejian-reader.vercel.app)

![阅笺书架界面](site/assets/screenshot-library-2.jpg)

## 功能

- **PDF 阅读**：pdf.js 连续滚动渲染，叠加透明文本层支持选择复制；长文档按视口懒加载。**划线**与电子书同一套五色小窗，位置按页内文本偏移记录（`pdf1:页:起点-终点`），缩放重绘、滚回、重开都贴回原文字，侧栏「划线」页可回看并跳回；一条划线只在同一页内成立。
- **电子书阅读**（EPUB / FB2 / FB2.ZIP / CBZ / MOBI / AZW3）：foliate-js 负责解包与分页，目录取自书内 NAV/NCX，`←` `→` / 空格翻页，点左右半屏或滚轮也能翻；**单页 / 双页**可切（窗口变窄时自动单页）；底部进度条可拖；`Ctrl+←/→` 跳章、`Home/End` 到首尾，翻到书外会明确提示；**书签**（`Ctrl+M`）随书保存，侧栏可回到任一处；**全书搜索**跨章命中、按章分组、点一下跳过去；书内脚注点开是小窗，不把正文顶走；**划线**在正文里选中文字即时取色（五色），画在正文之上的一层 SVG 上、不改书里排版，侧栏「划线」页按时间列出并可跳回或删除，随书落盘；插图与整页漫画点开即为整屏放大（滚轮缩放、双击复原、`Esc` 关闭）；**版式面板**（阅读工具栏「Aa」）调字号 / 行高 / 页边距 / 字体 / 对齐 / 强制覆盖书内样式与阅读姿势，改完即时重排，与 PDF、文本的排版档位互不干扰。位置按 **CFI** 记录，换窗口尺寸、改字号都不会丢失（页码是排版算出来的，存不得）；书内脚本一律不执行（清掉脚本资源与内联脚本，CSP 再兜一层）；书名与作者读自 OPF 元数据。漫画（CBZ）按**固定版面**整页显示，不套用字号与页边距；带 **DRM** 的书在打开前就会被认出来，明确告诉你是哪一种方案（Adobe ADEPT / Kindle），而不是报「文件损坏」；书内脚本在 EPUB 之外的格式上也一样不执行。
- **阅读姿势与辅助**（电子书）：**分页 ↔ 连续滚动**双模式（`Shift+J` / 工具栏 / 版式面板「阅读」组），切换按 CFI 保位置；滚动模式原生滚、节末自动接章，`←→` 跳章；**翻页动效**滑动 / 淡入 / 无三档，`prefers-reduced-motion` 强制无。**朗读**（`Shift+L`）用系统本地嗓音逐句读，当前句带一层比划线更淡的主题弱色高亮，自动翻页跟随、章末续读、书末自停；`Space` 播放/暂停、`Ctrl+[`/`]` 跳句；无本地嗓音时明确降级不假播放。**自动滚动**（`Shift+A`）滚动模式匀速推、分页模式定时翻，速度 1–10 可调，滚轮/按下即暂停；与朗读互斥，共用一条贴底辅助条。手动翻页/跳章/拖进度即停辅助。**进度刻度**：进度条轨道按章篇幅落章边界刻度（≤40 根自动抽稀），悬停/拖动浮出「章名 · 百分比」预览气泡，松手才跳。**选区动作**：选区条第二行复制 / 笔记 / 删除；笔记挂在划线上（≤500 字），侧栏可看可改、导出带 `**笔记：**` 行。
- **文本阅读**：`txt` / `log` / `csv` 与三十余种代码、配置扩展名直接打开；正文、等宽、表格三视图，行号与软换行可切；按 BOM + 探测自动识别编码，中文记事本存的 GBK 文本也不会乱码，判错了可在「信息」面板换成 GB18030 / Big5 / Shift_JIS 等重开并记住选择；代码类按扩展名语法高亮，超过 200KB 自动关掉并说明原因；CSV / TSV 按 RFC 4180 拆列，表头与行号列随滚动粘住；**超过 8MB 的日志按行索引 + 窗口加载**，100MB 也能打开、拖到底部，内存与文件大小无关。
- **正文字体**（电子书）：系统宋体 / 黑体 / 楷体三档常驻，另有 5 款 OFL 1.1 开源字体——霞鹜文楷 GB、思源宋体、思源黑体、Literata、EB Garamond；**安装包不带字体**，第一次点选时才从官方源下载，落在安装目录 `data/fonts/`，之后离线可用；下载显示百分比、失败可重试、成功后自动选中，移除时若正用着就退回系统宋体。下载只看官方域名、文件名收敛在字体目录内、文件头必须是 TrueType/OpenType。见 `docs/ebook-fonts.md`。
- **跨书检索**：书架搜索框同时搜书名与正文。文本 / Markdown / CSV / 代码走 Rust 按行流式扫（不建索引），PDF 用 pdf.js 逐页抽文本、电子书用 foliate 逐节抽正文，结果缓存在 `data/search/`，文件的体积或 mtime 一变就重建；命中单独成区、带页码或章节名与关键词高亮，**点一下直接落到那一行 / 那一页 / 那一章**（侧栏同步标出对应条目）。单本书打不开只跳过它自己，抬头里会说明有几本没参与。
- **侧栏四视图**：文档大纲跳章节、缩略图定位、文件信息（编码 / 行数 / 换行符 / 章节数）、全文档关键词搜索与高亮。
- **摘录导出**：电子书的划线与书签可一键**复制**或**导出为 Markdown**（`书名-摘录.md`）。输出含标题、作者、计数与导出时间，每条摘录是引用块、出处单独一行并带颜色名，带笔记的条目在引文下多一行加粗 `**笔记：**`；顺序按划的先后，行首的 `#` / `-` 会转义，直接粘进 Obsidian / Typora 不会散架。没有摘录时这两个按钮不出现。
- **打印与导出**：阅读工具栏最右侧的「⋯」按文档类型给出可做的事——Markdown 与文本可**打印**（`Ctrl/Cmd + P`，纸上只有正文，没有工具栏与侧栏）或**导出为独立 HTML**（样式写在文件里、本地图片编码成 data URL，换台机器双击就能看，导出的就是屏幕上的排版）；PDF 与电子书只提供**另存原文件**——它们的版面由原件决定，重排一遍只会更差；超大文本因为只加载一个窗口，同样只给副本，并在菜单里写明原因。
- **Markdown 阅读**：Rust 端 comrak 渲染 GFM（表格、任务列表、脚注、删除线、自动链接），标题自动生成目录锚点，代码块语法高亮；**划线**与电子书同一套五色小窗，选中即取色、可写笔记，位置按正文文本偏移记录，重开文件原位还在，右侧栏可按时间回看并跳回，导出 HTML 与打印带上颜色。
- **阅读排版**：纸白 / 夜读 / 护眼三套主题；正文字号 15 / 17 / 19 / 21px、行高 1.7 / 1.9 / 2.1、版心 620 / 720 / 820px；专注模式收起非正文元素。
- **阅读进度**：页码、缩放与滚动位置自动保存，下次打开回到原处。
- **阅读统计**：首页顶部给出份文档 / 在读 / 读完 / 累计阅读小时数，下方是近 30 天热力条与连续阅读天数。只统计「窗口在前台、确实停在阅读视图」的时间：切到别的应用、切回书架或连续四分钟无操作即暂停；按本地日期落盘，跨天自动分桶。
- **自定义分类**：自建分类给文档归类，一份文档归一个分类；拖拽即可归类，`Ctrl+点击` 多选后批量归类；分类可改名、改配色、删除（文档退回「未分类」）；分类、类型、状态、关键词四者叠加筛选。
- **状态与排序**：目录按类型 / 状态 / 分类三组组织，组头三层吸顶、各自折叠并自述当前选择；状态（在读 / 未读 / 读完）由进度派生、带计数。排序四轴（最近打开 / 最近添加 / 书名 / 阅读进度）可翻向、会记住；移除文档后 6 秒内可**撤销**，收藏、分类与进度原样恢复。
- **书架健康**：文件被移动或删除时，条目会标「已失效」并汇总到顶部提示条；右键或打开失败弹层里可**重新定位**到新位置，进度、分类、书签、划线都保留；失效记录可单独移除或一次清理（带撤销）。检查是手动的，不会在启动时误扫没挂载的网盘。
- **跨文档链接**：Markdown 里的相对链接（`[下一章](chapter-2.md)`、`notes.md#h-小节`）点击即在书架里打开目标，支持锚点定位与 txt / pdf 等其它格式；顶栏「返回」回到来处，位置原样恢复。标不在书架时只提示，不会把整个界面跳走。
- **命令面板**：`Ctrl/Cmd + K` 搜书、跳章节、切换主题、打开设置、导入文件。
- **双语界面**：简体中文 / English 可在设置中即时切换，选择会被记住。
- **自动更新**：启动后静默检查 GitHub Releases，发现新版本就在后台下载；设置 → 更新里可手动检查、看进度，点「立即重启安装」即可。升级会先卸载旧版本，`data/` 保留。
- **本地优先**：书架、设置与进度写在程序目录内的 `data/`，断网可用，复制目录即可迁移。

其他界面见 [官网](https://yuejian-reader.vercel.app) 与 [用户手册](docs/usage.md)。

## 下载

| 平台 | 安装包 | 系统要求 |
| --- | --- | --- |
| Windows | `YueJian.Reader_<version>_x64-setup.exe`（NSIS） | Windows 10 1803+ / WebView2 |
| macOS | `YueJian.Reader_<version>_universal.dmg` | macOS 10.15+，Intel 与 Apple Silicon 通用 |
| Linux | `YueJian.Reader_<version>_amd64.deb`、`amd64.AppImage` | 带 WebKitGTK 4.1 的发行版 |

安装包发布在 [GitHub Releases](https://github.com/biashz/yuejian/releases)，由 GitHub Actions 在三个平台上分别构建。

注意事项：

- **数据位置**：发布版的所有数据写入可执行文件同级的 `data/`；Linux AppImage 写入 `.AppImage` 文件同级目录。卸载或迁移时连同该目录一起处理即可。
- **macOS 首次打开**：安装包未做 Apple 公证，若提示“无法验证开发者”，请右键点击应用选择「打开」，或执行 `xattr -dr com.apple.quarantine "/Applications/YueJian Reader.app"`。
- **Linux AppImage**：下载后需要 `chmod +x` 再运行。
- **升级**：装过一次后不必再手动找安装包。Windows 版启动时会静默检查并下载新版本，设置 → 更新里确认进度后点「立即重启安装」；macOS / Linux 会提示前往 Releases 下载对应的 dmg / deb / AppImage。

## 技术栈

| 层 | 选型 | 说明 |
| --- | --- | --- |
| 应用外壳 | Tauri 2 | Rust 后端 + 系统 WebView，包体小、权限模型清晰 |
| 前端 | 原生 HTML / CSS / ES Module | 无打包器、无构建步骤，启动即加载 |
| PDF 渲染 | pdf.js | 画布渲染 + 文本层 + 搜索 |
| 电子书 | foliate-js（MIT，固定提交） | EPUB 解包、流式分页、CFI、目录；目录即代码副本，见 `docs/ebook-vendor-foliate.md` |
| Markdown | comrak | Rust 侧 GFM 解析，输出净化后的 HTML |
| 文本编码 | encoding_rs + chardetng | Firefox 同源实现，BOM + 探测判定，GBK / GB18030 不乱码 |
| 文本高亮 | highlight.js | 与 Markdown 代码块共用同一份离线构建与配色 |
| 表格解析 | 手写 RFC 4180 | 规则只有四条，不值得为此多引一个包；分隔符按表头内容判断 |
| 行索引 | memchr | SIMD 扫换行：22.8MB / 20 万行建索引 80ms，std 逐字节要 264ms |
| 持久化 | serde_json | 单文件 `state.json`，先写临时文件再重命名 |
| 应用更新 | GitHub Releases API + 系统 curl | 静默检查最新发布，后台下载 NSIS 安装包，退出应用后由安装器替换 |
| 图标 | Lucide（内联 SVG） | 零外部依赖 |
| 官网 | 静态 HTML + CSS | 通过 Vercel 托管，配置见 `vercel.json` |

## 项目结构

```
yuejian/
├── src/                     # 前端（作为 Tauri 的 frontendDist 直接加载）
│   ├── index.html
│   ├── styles.css
│   ├── js/
│   │   ├── app.js           # 入口：读取数据、应用设置、绑定事件
│   │   ├── api.js           # 前端调用 Rust 命令的唯一出口
│   │   ├── i18n.js          # 中英文案字典与语言切换
│   │   ├── update.js        # 更新桥接：查询 Release、下载、启动安装器
│   │   ├── reader-pdf.js    # pdf.js 封装：渲染、翻页、缩放、搜索
│   │   ├── reader-epub.js   # 电子书：挂载 foliate-view、事件桥接、CFI、脚本清洗
│   │   ├── reader-md.js     # Markdown 渲染与目录滚动同步
│   │   ├── reader-text.js   # 文本渲染：三视图、行号、软换行、语法高亮
│   │   ├── reader-csv.js    # CSV / TSV：分隔符判定、RFC 4180 解析、表格 HTML
│   │   ├── reader-bigtext.js # 大文件：行窗口渲染（虚拟滚动）、按行跳转
│   │   ├── shelf.js         # 书架：列表 / 网格 / 继续阅读 / 统计 / 四重筛选
│   │   ├── library-health.js # 检查书架、重新定位、清理失效记录
│   │   ├── book-menu.js     # 书架右键菜单
│   │   ├── library-index.js # 跨书检索的正文索引：PDF 逐页、电子书逐节，落盘复用
│   │   ├── library-search.js # 跨书检索：两条取数路径统一成同一结果形状
│   │   ├── library-hits.js  # 书架「全文命中」区渲染
│   │   ├── library-search-ui.js # 检索调度：防抖、作废、进度、点命中跳转
│   │   ├── categories.js    # 分类纯计算：排序、计数、配色、筛选判定
│   │   ├── category-ui.js   # 分类区、状态组、批量条与分类编辑弹层
│   │   ├── status.js        # 阅读状态派生（在读 / 未读 / 读完）与状态行定义
│   │   ├── sort.js          # 排序纯计算：四轴、自然方向、tiebreak
│   │   ├── sort-ui.js       # 排序工具条与菜单渲染
│   │   ├── view.js          # 视图切换、状态栏、窗口标题、语言切换
│   │   ├── actions.js       # 导入 / 移出 / 收藏 / 分类增删改 / 批量归类
│   │   ├── palette.js       # 命令面板
│   │   ├── preferences.js   # 主题与排版、设置面板、设置持久化
│   │   ├── update-ui.js     # 更新状态机与设置页的更新卡片
│   │   ├── bind/            # 事件绑定按事件域拆分
│   │   │   ├── index.js     # 聚合入口，按固定顺序调用六个域
│   │   │   ├── shelf.js     # 委托点击、导航、书架搜索与导入
│   │   │   ├── reader.js    # 文档栏、目录、工具栏、演示
│   │   │   ├── panels.js    # 命令面板、设置、窗口按钮、拖拽、右键
│   │   │   ├── keys.js      # 键盘快捷键与退出落盘
│   │   │   ├── category.js  # 分类筛选、编辑弹层、批量与拖拽归类
│   │   │   └── sort.js      # 排序菜单开合、切轴翻向、键盘与 Esc 分层
│   │   ├── core/            # dom / session / constants / format / feedback
│   │   └── reader/          # panes / open / cross-link / toolbar / ctx-* / present / progress / ebook-* / footnote / bookmarks / highlight / export-marks / marks-tools / marks-export / doc-export / doc-print / doc-menu
│   └── vendor/              # 由 npm run vendor 生成的离线资源
├── src-tauri/
│   ├── src/
│   │   ├── main.rs          # 入口
│   │   ├── lib.rs           # 窗口创建与命令注册
│   │   ├── commands.rs      # 书架、导入、进度、设置等命令
│   │   ├── markdown.rs      # Markdown → HTML 与目录提取
│   │   ├── text.rs          # 文本编码判定、解码、类型分类、截断
│   │   ├── store.rs         # state.json 读写与数据结构
│   │   └── paths.rs         # 运行时数据目录解析
│   ├── tauri.conf.json      # 通用配置
│   ├── tauri.windows.conf.json / .linux / .macos   # 各平台打包目标
│   └── capabilities/        # 权限白名单
├── site/                    # 官网静态站（Vercel 部署源）
├── scripts/
│   ├── dev.mjs              # dev / build / bundle 统一入口
│   ├── check-undefined.mjs  # 静态检查：调用了但未声明/未导入的函数
│   ├── smoke-reader.mjs     # 真浏览器冒烟：打开/翻页/缩放/快捷键全流程
│   ├── e2e-ebook.mjs        # 真机端到端：起 release 程序，在 WebView2 里读 EPUB
│   ├── lib/make-epub.mjs    # 现场生成 EPUB 样本（冒烟与 E2E 共用同一字节源）
│   └── vendor-assets.mjs    # 从 node_modules 提取 pdf.js 等资源
├── docs/                    # 产品、设计、开发与使用文档
├── .github/workflows/build.yml   # 三端构建 + Release 上传
└── vercel.json              # 官网托管配置
```

## 本地开发

前置条件：Node.js 20+、Rust 1.77+，以及各平台 WebView 依赖（Windows 为 WebView2，Linux 需 `libwebkit2gtk-4.1-dev`、`libgtk-3-dev` 等）。

```bash
npm install      # 安装 Tauri CLI 与 pdf.js
npm run vendor   # 首次或升级依赖后：把 pdf.js 资源与 highlight.js 同步到 src/vendor
npm run dev      # 增量编译 debug 版并启动应用
```

数据目录在调试构建下为项目根目录的 `.data/`，不会污染 `src-tauri/target`。

### 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 增量编译 debug 版并启动应用（前端为原生文件，改动后重新运行即可） |
| `npm run build` | 编译 release 二进制但不生成安装包（`tauri build --no-bundle`） |
| `npm run bundle` | 构建当前平台的安装包 |
| `npm run vendor` | 同步前端离线资源到 `src/vendor`：pdf.js 取自 `node_modules`，highlight.js 下载官方浏览器构建，foliate-js 按固定提交逐个文件拉取 |
| `npm run check` | 静态检查全部前端模块，报出「调用了但没声明/没导入」的函数；有问题时退出码为 1 |
| `npm run smoke` | 用本机 Chrome 无头跑真浏览器冒烟（打开 Markdown / PDF / EPUB / 文本 / CSV、翻页、缩放、三视图切换、代码高亮、表格粘性表头、Ctrl+B、CSP 生效），无未捕获异常才通过；未装 Chrome 时跳过 |
| `npm run e2e` | 先 `npm run build`，再起 release 程序并在真实 WebView2 里读一本现场生成的 EPUB：验 CSP 没挡住 Tauri 注入、`asset:` 协议、ACL、目录与 CFI、书内脚本被清掉；需 Windows |
| `npm run version:bump` | 手动递增版本号（默认 patch，可加 `--minor` / `--major` / `--set 1.2.3`） |
| `npm run tauri -- <args>` | 透传任意 Tauri CLI 参数 |

构建期下载的依赖都收敛在项目内：Cargo 目标目录由脚本指定，npm 缓存由 `.npmrc` 指向 `.cache/npm`；Windows 打包时脚本会把 `%LOCALAPPDATA%\tauri` 临时链接到 `.cache/tauri`，结束后只移除链接。

## 构建与发布

[.github/workflows/build.yml](.github/workflows/build.yml) 在 `v*` 标签推送（或手动 `workflow_dispatch`）时并行执行三个任务：

1. `windows-latest` → NSIS 安装包
2. `ubuntu-22.04` → deb + AppImage
3. `macos-latest` → 通用架构（`--target universal-apple-darwin`）dmg

每个任务上传 Artifact，并在打标签时用 `softprops/action-gh-release` 把本平台产物追加到同名 Release；Release 说明只由 Windows 任务生成，避免重复。

版本号规则：

- 版本号同时存在于 `package.json`、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml` 与 `Cargo.lock`，由 [scripts/bump-version.mjs](scripts/bump-version.mjs) 一次改齐，任一文件缺少版本字段会直接失败，不会留下半新半旧的版本号。
- 每次 push 到 `main`，[.github/workflows/version.yml](.github/workflows/version.yml) 会在最新提交上自动 patch 递增（`0.1.0` → `0.1.1`），并以 `chore(release): vX.Y.Z [skip version]` 提交回仓库；同一分支的递增串行执行，避免并发冲突。
- 因此 CI 递增后本地会落后一个提交，下次推送前先 `git pull --rebase`。
- 自动递增不创建标签，安装包仍由手动推送的 `v*` 标签触发构建；标签必须等于 `v` + 当前版本号（例如版本 `0.1.10` 对应标签 `v0.1.10`），[build.yml](.github/workflows/build.yml) 会校验，不一致直接失败。
- 因此发版流程是：先 `git pull` 拿到最新版本号，再按该版本号打标签推送；这样安装包、Release 与应用内显示的版本号始终一致。
- 需要跳过某次递增时，把 `[skip version]` 写在提交信息开头（正文中出现该字样不会触发跳过）。

## 数据与迁移

```
data/
├── state.json      # 书架 + 设置 + 阅读进度
├── search/         # 跨书检索的正文索引（每本书一份 <id>.json，删书时一并清掉）
├── fonts/          # 按需下载的开源正文字体（删除后可在版式面板重新下载）
└── webview2/       # 系统 WebView 的用户数据目录（Windows 下即 WebView2）
```

`state.json` 结构（节选）：

```jsonc
{
  "version": 1,
  "books": [
    {
      "id": "a1b2c3",              // 由文件路径哈希生成，重复导入不会产生副本
      "path": "D:\\docs\\paper.pdf",
      "title": "纸页上的呼吸",
      "author": "",
      "kind": "pdf",               // pdf | markdown | text | ebook
      "size": 2483102,
      "pages": 6,
      "words": 0,
      "addedAt": 1762300000000,        // 毫秒时间戳
      "lastOpenedAt": 1762390000000,
      "favorite": false,
      "progress": { "ratio": 0.42, "page": 3, "zoom": 1.0 }
    }
  ],
  "settings": {
    "theme": "paper",              // paper | night | sepia
    "fontSize": 17,
    "lineHeight": 1.9,
    "measure": 720,
    "showCtx": true,
    "zen": false,
    "language": "zh"               // zh | en
  }
}
```

## 官网

[site/](site/) 是独立于应用的静态站点，包含 SEO 所需的 canonical、Open Graph / Twitter 卡片、`SoftwareApplication` 与 `FAQPage` 结构化数据、`robots.txt` 与 `sitemap.xml`。

[vercel.json](vercel.json) 把 `site/` 指定为输出目录并跳过安装与构建，导入仓库后无需任何手动配置；完成 Vercel 的 Git 集成后，push `main` 即自动重新部署。若更换域名，需要同步修改 `site/index.html` 中的 canonical / og:url / og:image，以及 `site/robots.txt`、`site/sitemap.xml`。

## 文档

| 文档 | 内容 |
| --- | --- |
| [用户手册](docs/usage.md) | 安装、导入、阅读、快捷键、数据迁移与常见问题 |
| [产品功能规划](docs/product-spec.md) | 定位、场景、功能地图、非功能需求、数据模型 |
| [设计契约](docs/design-contract.md) | 视觉 token、组件规范、App Shell 与页面清单 |
| [开发任务规划](docs/dev-plan.md) | 里程碑拆解与实现顺序 |
| [分类功能规划](docs/feature-categories.md) | 分类的数据模型、交互语义、边界与验收标准 |
| [分类界面设计](docs/ui-categories.md) | 分类区规格、状态矩阵、配色 token 与文案 |
| [书架工具规划](docs/feature-shelf-tools.md) | 状态筛选、四轴排序、移除撤销的调研、数据模型与验收 |
| [书架工具界面设计](docs/ui-shelf-tools.md) | 目录三组吸顶、排序菜单与撤销提示条的规格与状态矩阵 |
| [书架健康规划](docs/feature-library-health.md) | 失效检测、重新定位与清理的取舍、Rust 命令与验收标准 |
| [跨文档链接规划](docs/feature-cross-links.md) | 相对链接解析、锚点、返回栈与边界口径 |
| [Markdown 划线规划](docs/feature-markdown-marks.md) | 文本偏移锚定、`<mark>` 绘制、侧栏跳回与边界口径 |
| [PDF 划线规划](docs/feature-pdf-marks.md) | 页内文本偏移锚定、文本层重贴、跨页口径与验收 |
| [阅读统计规划](docs/feature-reading-stats.md) | 前台计时、按日落盘、热力条与连续天数的口径 |
| [电子书阅读规划](docs/feature-ebook-reading.md) | 双阅读模式、朗读与自动滚动、划线与笔记的语义与验收 |
| [电子书阅读界面](docs/ui-ebook-reading.md) | 阅读工具栏、版式面板、辅助条与状态矩阵 |
| [正文字体](docs/ebook-fonts.md) | 按需下载的字体清单、校验、落盘位置与回退 |
| [摘录导出](docs/feature-export.md) | 摘录的数据来源、Markdown 输出格式、两个出口与边界 |
| [跨书全文检索](docs/feature-search.md) | 两条取数路径、索引格式与失效、命中区交互与不做的事 |
| [打印与导出](docs/feature-doc-export.md) | 按格式分流、打印舞台与平台差异、导出 HTML 的取数与图片内联 |

## 参与贡献

欢迎提交 Issue 与 Pull Request。改动前端时保持零构建步骤；新增 Rust 命令需在 `commands.rs` 中注册，并通过 `js/api.js` 暴露给前端。

前端按职责分模块，跨模块只通过 import 的函数调用通信：共享的界面状态集中在 `core/session.js`，双栏相关的可变状态（`splitMode` / `linkSync` / `activePaneIndex`）只由 `reader/panes.js` 写入，其余模块以只读方式引用其 live binding。新增交互优先放进已有模块，不要重新堆回 `app.js`。

## 许可证

[MIT](LICENSE) © 2026 bias
