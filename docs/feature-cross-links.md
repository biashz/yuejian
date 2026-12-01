# 跨文档链接 — Markdown 内链跳转 · 功能规划

> 目标：Markdown 里写 `[下一章](chapter-2.md)`、`[同上](../notes/todo.md#h-事项)`，
> 点一下就在阅笺里打开那本书，而不是弹一句「暂不支持」。
> 一句话：**笔记之间的链接，在阅读器里点得通。**

## 1. 背景与证据

- 欠账是明说的：[bind/shelf.js](../src/js/bind/shelf.js) 的 md 链接委托只处理三种 href——`http(s)` 复制、`#` 本页锚点、`.md` 弹「暂不支持跨文档跳转」（`toast.crossDoc`）。相对链接指向 `notes.pdf`、`run.log`、`a.epub` 时连这条 toast 都轮不到：WebView2 没有 `on_navigation` 拦截（`src-tauri/src/lib.rs` 无相关钩子），点击会直接尝试页面跳转，把整个应用带离阅读界面。
- 解析积木已经齐了：[reader-md.js:27](../src/js/reader-md.js) 的 `resolvePath(dir, src)` 已经负责相对路径 → 绝对路径（含 `..` 归一、`file:///`、百分号解码），渲染器已用它解析正文图片；`doc.dir` 由 Rust 在 `OpenDoc::Markdown` 里给出（`commands.rs`）。本期不需要新的 Rust 命令。
- 锚点一侧也是现成的：comrak 用 `header_ids = "h-"` 生成标题 id（[markdown.rs:20](../src-tauri/src/markdown.rs)），目录与 `scrollToHeading` 已按这份 id 定位。
- 目标书查找无需新索引：书架记录里有 path，`Book.id` 与路径解绑之后 path 就是唯一路径真相（见 feature-library-health 第 3 节），按小写归一比对即可。
- 冒烟基架已有现成夹具：`b-md` 指向 `C:/fixtures/demo.md`（[smoke-reader.mjs:177](../scripts/smoke-reader.mjs)），`open_book` 桩按 kind 分发，补一份 `notes.md` 夹具即可覆盖跳转/返回/缺失三条路径。

## 2. 范围

### 2.1 本期做

1. **相对链接拦截**：md 正文里所有「非绝对 scheme」链接统一拦截，不再漏给 WebView2。`http(s)` 保持复制、`#` 保持本页滚动。
2. **按路径找书**：相对路径经 `resolvePath(当前书目录)` 解析后，按路径（小写、正斜杠归一）在书架里找目标书；找到即同栏打开。目标任意格式（md / txt / pdf / epub）都可跳。
3. **锚点定位**：`other.md#h-小节` 打开后滚到对应标题；定位查找限定在目标栏的滚动区（双栏时两个文档可能有同名 id）。
4. **返回上一文档**：跳转来源压入本栏会话栈，阅读器顶栏出现「返回」按钮；返回时利用原有的进度回写／恢复机制回到原位置，不需要额外记录滚动量。
5. **缺失兜底**：目标不在书架时 toast「目标文档不在书架中」，不跳转、不留半截状态。

### 2.2 本期不做（写下来，避免反复）

| 不做 | 理由 |
| --- | --- |
| 目标不在书架时自动导入 | 链接常指向已删除/未同步的文件，自动往书架塞条目会制造噪音；先保持书架是用户显式维护的集合 |
| 多级「前进」历史（浏览器式前进/后退） | 阅读器的位置状态挂在书上而非 URL 上，前进语义含混；本期的返回只解决「跳过去还能跳回来」 |
| 双栏自动联动（跳转时另一栏跟着开） | 分栏是会话级显式操作，自动拆栏/换栏都在替用户做决定 |
| Wiki 链接语法 `[[x]]` / 反链面板 | 那是知识库产品的形态，超出「让普通 md 链接生效」的边界 |
| 跨文档划线/脚注等其它跳转形态 | 本期的通道只覆盖 a[href] 点击 |
| 识别链接目标被移动后的旧路径 | 与书架缺失态一致：目标按现库路径精确匹配，找不到就是找不到 |

## 3. 数据模型：零新增持久字段

- `Book` / settings 均不变。
- 返回栈是本栏会话状态：`pane.crossStack = []`（存 `{ id }`，上限 20 条），不落盘——与分栏、失效标记同一口径。新开文档（非跳转入口）时清空，避免「从书架随意打开一本，返回却跳去别处」。
- 位置恢复不存新字段：跳转前 `openBook` 本来就会 `flushPaneProgress` 把当前比例写回来源书，返回时来源书按自己的 `progress.ratio` 原位恢复。

## 4. 技术方案

### 4.1 Rust

无改动。`resolvePath` / `doc.dir` / comrak 标题 id / 进度回写全部复用。

### 4.2 前端

新建 **`src/js/reader/cross-link.js`**（叶子模块：不 import `open.js`，避免环）：

| 导出 | 行为 |
| --- | --- |
| `resolveCrossTarget(pane, href)` | 剥 `#fragment` 与 `?query` → `resolvePath(pane.doc?.dir \|\| dirOf(pane.book?.path), path)` → 归一（反斜杠转 `/`、小写）后在 `state.books` 里找书；返回 `{ book, anchor }` 或 `null` |
| `pushCross(pane, id)` / `popCross(pane)` | 会话栈操作，去重（与栈顶相同不压）、截断到 20 条 |
| `clearCross(pane)` | 手动打开文档时清栈 |
| `updateCrossBack()` | 按活动栏刷新顶栏「返回」按钮的显隐；`activatePane` / `openBook` 尾部调用 |

改动点：

- **`bind/shelf.js` 链接委托**：`http(s)` 与 `#` 分支保持不变；其余不带 scheme 的 href 全部 `preventDefault`，交 `openCrossDoc`。跳转编排放在这里（本文件已 import `openBook`、`panes`、`toast`）：
  1. `resolveCrossTarget` 为空 → `toast(t("toast.crossDocMissing"))`；
  2. 压栈当前书 id → `await openBook(target.id, pane, { cross: true, anchor })`；
  3. 打开失败会 `closePaneDoc`（`pane.book` 变空）→ 出栈回滚，按钮不悬空。
- **`reader/open.js` `openBook(id, pane, { encoding, cross, anchor })`**：`!cross` 时 `clearCross(pane)`；markdown 渲染完成后若带 `anchor` 则 `scrollToHeading`；尾部 `updateCrossBack()`。
- **`reader-md.js` `scrollToHeading`**：查找从全局 `getElementById` 改为在传入滚动区内 `querySelector("#" + CSS.escape(id))`，双栏同名标题不再串栏（原单栏行为不变）。
- **`reader/panes.js`**：`initPanes` 的 pane 对象加 `crossStack: []`；`activatePane` 尾部调 `updateCrossBack()`。
- **`index.html`**：doc-bar 的「书架」按钮后新增 `<button class="ghost-btn" id="crossBackBtn" hidden>`（复用 `#i-arrow-left`，文案 `reader.crossBack`）。
- **`bind/reader.js`**：绑 `#crossBackBtn` 点击——弹栈拿来源 id，`openBook(id, pane, { cross: true })`。
- **`i18n.js`**：删除 `toast.crossDoc`，新增 `toast.crossDocMissing`（目标文档不在书架中）、`reader.crossBack`（返回）/ 英文对等。

## 5. 边界与异常

| 情形 | 行为 |
| --- | --- |
| `other.md` 不带锚点 | 打开目标书，位置恢复它自己的阅读进度 |
| `other.md#h-小节` | 打开后滚到该标题；标题不存在则停在进度位置，不报错 |
| 百分号编码 / 中文文件名（`a%20b.md`、`笔记.md`） | `resolvePath` 已解码；路径比对小写归一 |
| `..` 越出根目录 | `normalize` 弹出多余段后自然不命中任何书 → 缺失 toast |
| 目标大小写与书架记录不同（Windows） | 小写比对，命中 |
| 目标是书架上已有的 txt / pdf / epub | 照常按 kind 打开（走各自渲染器） |
| 目标链接到目录或不存在文件 | 缺失 toast |
| `file:///C:/...` 绝对链接 | `resolvePath` 支持，命中则跳 |
| 已有 scheme（`mailto:`、`ftp:`） | 不拦，维持现状（WebView 默认行为） |
| 跳转中途目标打开失败（文件缺失/损坏） | 栈回滚；缺失/错误文案沿用书架健康的统一失败入口 |
| 双栏时同 id 标题互串 | 锚点查找限定在本栏 scroll-area |
| 手动从书架另开一本 | 清空本栏返回栈，按钮隐藏 |
| 返回目标 == 当前文档 | 出栈时跳过同 id，避免空跳 |
| 新窗口/重启 | 栈不落盘，重启后无返回按钮 |

## 6. 验收标准

- md 里相对链接指向库内 md → 点击打开目标书；「返回」回到来源书且位置不变。
- 链接带 `#h-标题` → 打开后落在对应标题处。
- 链接指向库内 txt / pdf → 按对应阅读器打开。
- 链接指向库外/不存在文件 → 只出一条「不在书架」toast，界面不动。
- 相对链接指向任意格式时不再发生 WebView 页面跳转（原漏网行为消失）。
- `npm run check` / `npm run smoke` 全绿；smoke 新增「跳转 → 返回」「缺失截图」「锚点/跨格式」用例。

## 7. 实施拆分

| ID | 任务 | 主要文件 | 依赖 |
| --- | --- | --- | --- |
| T1 | `cross-link.js`：目标解析、会话栈、返回按钮显隐 | `src/js/reader/cross-link.js`（新） | — |
| T2 | 链接拦截改造 + 跳转编排 + 返回绑定 | `bind/shelf.js`、`bind/reader.js`、`index.html` | T1 |
| T3 | `openBook` 选项（cross/anchor）+ 栈清理 + 尾部刷新 | `reader/open.js`、`reader/panes.js` | T1 |
| T4 | `scrollToHeading` 栏内查找 | `reader-md.js` | — |
| T5 | i18n：删 `toast.crossDoc`、加三条新文案（zh/en） | `i18n.js` | T2 |
| T6 | smoke 用例（夹具补 `notes.md`）＋ usage/README | `scripts/smoke-reader.mjs`、`docs/usage.md`、`README.md` | T1–T5 |

发布沿用现有节奏：`check` → `smoke` 全绿后一条 `feat(reader)` 提交，CI 升 0.1.48 并打 tag；e2e 仅覆盖电子书真机路径，本期不需要。
