# PDF 划线与笔记 · 功能规划

> 目标：PDF 里选中一段文字，也能像电子书与 Markdown 一样划线、写笔记，缩放和重开都跑不掉。
> 一句话：**三种格式共用一个划线体系，PDF 不该是唯一的空白。**

## 1. 背景与证据

- 划线这一层早已格式无关：`highlight-menu.js` 只认颜色与回调，`highlight.js` 按书 id + `cfi` 字符串落盘，`ctx-notes.js` 与摘录导出都只读 `pane.book.highlights`。Markdown 版（v0.1.49）证明了「自定义位置串 + DOM 包裹」这条路走得通。
- PDF 缺的只是位置与绘制：`openPdf` 不绑选区，`TABS_BY_KIND.pdf` 没有「划线」页，`bind/reader.js` 的 `data-note-hit` 只分电子书与 Markdown。
- 文本层是现成的：`reader-pdf.js::paintPage` 每页都渲染 `pdfjsLib.TextLayer`（[reader-pdf.js:370](../src/js/reader-pdf.js)），文字可选中可复制，只是 `color: transparent`——给它垫一层背景就是划线。`TextLayer` 的文本顺序由内容流决定，同一页在任何缩放下都一致，页内字符偏移可以当锚点。
- 页面是虚拟化的：`unloadPage` 会把屏外页恢复成占位、丢弃 DOM，重进视口再 `paintPage`。所以划线不能只在「打开时画一次」，必须在**每次页绘制完成**后重贴。
- 导出/打印不涉及 PDF：PDF 的文档操作只有「另存原文件」（`doc-export.js::docCapabilities`），划线只进侧栏与摘录，不改变这条边界。

## 2. 范围

### 2.1 本期做

1. **选区取色**：在 PDF 文本层里选中文字，浮出与电子书 / Markdown 同一个小窗（五色 + 复制 / 笔记），位置存成 `pdf1:<页码>:<起点>-<终点>`（页内文本层字符偏移）。
2. **页重绘重贴**：每页绘制完成时按偏移把文字段包回 `<mark>`；缩放、重开、滚出再滚回都由这一个钩子恢复。
3. **点已有划线**：同一小窗换色 / 删除 / 改笔记 / 复制原文。
4. **侧栏**：PDF 增加「划线」页；点一条跳到该页并闪烁。摘录复制 / 导出沿用现有按钮（label 记「第 N 页」）。

### 2.2 本期不做（写下来，避免反复）

| 不做 | 理由 |
| --- | --- |
| 跨页选区 | 一条划线跨两页要拆成两条记录、两套跳转，交互与侧栏呈现都会变复杂；本期只接同一页内的选区，跨页不弹小窗 |
| 扫描件 / 无文本层的 PDF | 没有字符就没有可锚定的位置，宁可划不了，也不做图像坐标与文字映射的猜测 |
| 文本类划线 | 文本文件有等宽 / 表格 / 大文件窗口三种视图，偏移会随视图变化；留到单独一版 |
| 导出 HTML / 打印带划线 | PDF 只另存原文件，这条边界不因为划线而改动 |
| 页内高亮前景色 / 下划线样式 | 文本层文字必须保持透明，只能垫背景色；改字色会和画布叠出重影（见现有 `::selection` 注释） |

## 3. 数据模型：零后端改动

- `Highlight.cfi` 复用为 `pdf1:<page>:<start>-<end>`。坐标系是**该页文本层**按文档顺序拼接的纯文本；`<mark>` 包裹不增减文字，缩放重绘前后偏移一致。
- `label` 在创建时写「第 N 页」（英文环境写 `Page N`，随当时的界面语言）；`text` 是选中原文，后端照旧截 400 字、笔记截 500 字。
- 删除 / 换色 / 改笔记沿用 `set_highlight`；不新增字段、不改命令。

## 4. 技术方案

### 4.1 Rust

无改动。

### 4.2 前端

| 文件 | 变更 |
| --- | --- |
| `reader/range-marks.js`（新增） | 从 `md-marks.js` 抽出共用件：文本偏移、清标记、按区间包 `<mark>`、小窗坐标 |
| `reader/md-marks.js` | 改用共用件，行为不变 |
| `reader/pdf-marks.js`（新增） | 按页绘制划线、选区捕获、划线点击、`jumpToPdfMark` |
| `reader-pdf.js` | 构造参数加 `onPaint(pageNo, sheet)`；`paintPage` 在文本层就绪后回调 |
| `reader/open.js` | `openPdf` 绑定一次事件；`ensurePdfReader` 传 `onPaint` 转发给 `paintPdfSheet` |
| `reader/ctx.js` | `TABS_BY_KIND.pdf` 增加 `notes` |
| `bind/reader.js` | `data-note-hit` 增加 `pdf1:` 分支 |
| `styles.css` | `.pdf-mark` 光标、字色 `inherit`（文本层必须保持透明）与闪烁（复用 `mdMarkFlash`） |
| `i18n.js` | 无新增：label 复用 `reader.pageN`（「第 N 页」/「Page N」） |

关键实现：

- **偏移**：与 Markdown 同法——从文本层开头到选区边界建探针 Range，`toString().length` 即偏移。
- **绘制**：`paintPage` 完成后，取该书所有 `pdf1:<本页>` 的划线，按起点排序逐段包 `<mark class="pdf-mark">`；重叠跳过后来者。
- **重贴入口**：`onPaint` 管「页重绘」，`registerRepaint` 钩子（v0.1.49 已有）管「增删改」，两者都落到同一个 `paintPdfMarks(pane, pageNo, sheet)`。页面被卸载时随 DOM 一起消失，不需要清理。
- **选区**：`mouseup` 时选区两端必须落在同一个 `.pdf-sheet` 的文本层里；跨页直接不弹。
- **点击划线**：`pdfStack` 上事件委托 `closest("mark.pdf-mark")`；选区未收时让位给选区逻辑。
- **跳回**：`goPage(page, false)` 后轮询等第一段 `<mark>` 出现（页可能在卸载态，需要重绘），再 `scrollIntoView` 居中并闪烁。

## 5. 边界与异常

| 情形 | 行为 |
| --- | --- |
| 缩放 / 窗口尺寸变化 | 页重绘 → `onPaint` 按偏移重贴；`is-scaling` 期间文本层本就不显示 |
| 滚出视口被卸载 | 标记随 DOM 丢弃；回到视口重新绘制时重贴 |
| 选区跨两页 | 不弹小窗（本期口径），需要分别划 |
| 扫描件 / 无文本层 | 选不了文字，自然划不了 |
| 页内多栏 / 表格 | 按文本层顺序锚定；跨栏选区拆成每段一个 `<mark>`，仍是一条记录 |
| 文件被外部替换、页数变化 | 越界页码不画；页内偏移越界不画。记录保留，侧栏可删 |
| 双栏同一 PDF | 两栏各自的 sheet 与标记互不影响，同一 cfi 可在两栏同时出现 |
| 点击目录页热区 | 目录热区在文本层之上（`z-index: 2`），仍优先跳页，不抢划线 |
| 条目到 500 上限 | 后端原文报错，toast 展示 |

## 6. 验收标准

- 在 PDF 第 2 页选中文字 → 五色小窗 → 选色，文字带底色，侧栏「划线」出现该条（label = 第 2 页）。
- 缩放 ± / 滚开再滚回 → 划线仍在原文字上；关闭重开 → 仍在。
- 侧栏点该条 → 跳到第 2 页并闪烁；点正文里的划线 → 可换色 / 删除 / 写笔记。
- 跨页拖选不弹小窗，也不产生记录。
- `npm run check` / `npm run smoke` / `npm run e2e` 全绿；smoke 新增「PDF 选区划线 → 缩放重贴 → 侧栏跳回 → 删除」。

## 7. 实施拆分

| ID | 任务 | 主要文件 | 依赖 |
| --- | --- | --- | --- |
| T1 | 抽出共用偏移 / 包裹件，Markdown 改用 | `reader/range-marks.js`、`reader/md-marks.js` | — |
| T2 | PDF 划线绘制、选区、点击、跳回 | `reader/pdf-marks.js` | T1 |
| T3 | 页绘制钩子与打开流程、侧栏标签、跳回分支、样式 | `reader-pdf.js`、`reader/open.js`、`reader/ctx.js`、`bind/reader.js`、`styles.css` | T2 |
| T4 | 文档与测试：README、usage §5、smoke 用例（PDF 样本页文字改 ASCII 以便断言） | `README.md`、`docs/usage.md`、`scripts/smoke-reader.mjs` | T1–T3 |

发布沿用现有节奏：`check` → `smoke` → `e2e` 全绿后一条 `feat(reader)` 提交，CI 升 0.1.50 并打 tag。
