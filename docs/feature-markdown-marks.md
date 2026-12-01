# Markdown 划线与笔记 · 功能规划

> 目标：读 Markdown 笔记时也能像读电子书一样划线、写笔记，重开文件原位还在。
> 一句话：**划线是阅读笔记的最小单位，不该只有 EPUB 有。**

## 1. 背景与证据

- 划线这套 UI 早已格式无关：`highlight-menu.js` 的小窗只认「颜色 + 回调」，`highlight.js` 的 `addHighlight / recolor / setNote / removeHighlight` 全部按书 id + `cfi` 字符串操作，`ctx-notes.js` 渲染的是 `pane.book.highlights`，`marks-export.js` 导出同样不看 kind。
- 唯一卡在电子书上的是**位置来源**：`highlight-actions.js::askHighlight` 从 `pane.ebook.selectionCfi(range)` 取 CFI，`bind/reader.js` 里没有 Markdown 的选区处理，`TABS_BY_KIND` 也没有 markdown 项——侧栏「划线」页在 Markdown 上根本不出现。
- 后端不需要动：`set_highlight` 只要求 `cfi` 非空，对内容零解析（[commands.rs](../src-tauri/src/commands.rs) 第 734 行起）。原以为要扩位置字段，实际 `cfi` 本来就是不透明键。
- Markdown 的渲染是我们自己的 DOM（`renderMarkdown` 写进 `.md-doc`，comrak 输出）。同一份源文件、同一个渲染器，正文的文本序列是确定的——**字符偏移**天然可复现。
- 导出与打印按 DOM 克隆（`doc-export.js::snapshot` 复制 `mdDoc`），所以只要划线画成正文里的 `<mark>`，导出 HTML 与打印自动带上，不用另写一条管线。

## 2. 范围

### 2.1 本期做

1. **选区取色**：在 Markdown 正文里选中文字，浮出与电子书同一个小窗（五色 + 复制 / 笔记），位置以 `md1:起点-终点` 全文文本偏移存进 `highlight.cfi`。
2. **重开恢复**：渲染完成后按偏移把文字段包回 `<mark>`；颜色写内联背景，不依赖 CSS 变量。
3. **点已有划线**：同一小窗换色 / 删除 / 改笔记 / 复制原文。
4. **侧栏**：Markdown 增加「划线」标签页；点击跳回原处并闪烁几下。摘录的复制 / 导出沿用现有按钮，自然覆盖。
5. **导出与打印**：克隆 DOM 时 `<mark>` 带着内联颜色一起走，不需要额外处理。

### 2.2 本期不做（写下来，避免反复）

| 不做 | 理由 |
| --- | --- |
| 文本类划线 | 文本文件有等宽 / 表格 / 大文件窗口三种视图，窗口渲染下 DOM 里根本没有全文，偏移无从谈起；先让「真笔记」格式可用 |
| PDF 划线 | PDF 是画布位图，位置要落到坐标与页，和文本流是两套模型 |
| 文件改动后的锚定 | 偏移以渲染结果为准，源文件改了就可能漂移；越界就不画（记录保留），重新选中再划一次比重算映射便宜 |
| 重叠划线嵌套 | 后画的与已有区间重叠就跳过不画，删掉旧的那条即恢复；嵌套 `<mark>` 的切分与还原价值不成正比 |
| Markdown 书签 | 书签按钮与 `toggleBookmark` 走电子书 CFI，本期只接划线；侧栏只加「划线」一页 |

## 3. 数据模型：零后端改动

- `Highlight.cfi` 复用为位置字符串：`md1:<start>-<end>`，坐标系是渲染后正文按文档顺序拼接的纯文本（只数文本节点）。`<mark>` 包裹不增减文字，所以绘制前后偏移不变。
- `label` 记划线起点前最近的标题文本（没有则空，侧栏回退显示「正文」）；`text` 是选中原文，后端照旧截 400 字、`note` 截 500 字。
- 删除 / 换色 / 改笔记全部沿用 `set_highlight`；`MAX_HIGHLIGHTS = 500` 的上限与错误文案照旧。

## 4. 技术方案

### 4.1 Rust

无改动。

### 4.2 前端

| 文件 | 变更 |
| --- | --- |
| `reader/md-marks.js`（新增） | 偏移计算、`<mark>` 绘制、选区捕获、划线点击、`jumpToMark` |
| `reader/highlight.js` | 增加 `registerRepaint` 钩子：增删改后除了电子书 overlayer，也通知 Markdown 整份重贴 |
| `reader/open.js` | `openMarkdown` 里绑定一次事件、渲染后调用 `paintMarkdownMarks` |
| `reader/ctx.js` | `TABS_BY_KIND` 增加 `markdown: ["toc", "notes", "find"]`（信息页只认文本类，不给） |
| `bind/reader.js` | `data-note-hit` 分支：`md1:` 前缀走 `jumpToMark`，其余仍交给电子书的 `showAnnotation` |
| `styles.css` | `.md-mark` 闪示与打印保色；背景色本身内联 |

关键实现：

- **偏移**：`Range.cloneRange()` 换成「从正文开头到选区边界」的探针 Range，`toString().length` 即偏移；不手写 TreeWalker 数节点，跨元素边界（选区起点落在段落元素上）也成立。
- **绘制**：TreeWalker 按文本节点累计长度，把落在区间内的片段从**后往前**包 `<mark>`（段内切分不影响前面各段的偏移）；先清旧标记再整份重贴，与电子书 overlayer 的幂等策略一致。
- **重叠**：按起点排序后依次画，起点落在已画区间内就跳过。
- **选区与小窗**：`mouseup` 时若选区非空且完全在 `.md-doc` 内即弹窗；坐标直接取 Range 的视口矩形（主文档坐标，不需要 iframe 折算）。选中区域与已有划线相交时，改弹那条的小窗，而不是叠一条画不出来的新线。
- **点击划线**：`click` 事件里 `closest("mark.md-mark")`；若此时选区未收起（拖选结束）则让位给选区逻辑。

## 5. 边界与异常

| 情形 | 行为 |
| --- | --- |
| 划线后文件被编辑 | 偏移可能落到别的句子上；越界不画，记录保留，侧栏可删 |
| 选区跨段落 / 跨代码块 | 每段一个 `<mark>`，整体作为一条划线，侧栏一条 |
| 选区与已有划线部分重叠 | 弹已有那条的小窗（换色 / 删除）；不新建 |
| 双栏打开同一文档 | 两栏各自渲染、各自贴标记；同一 cfi 互不影响 |
| 点击已有划线时选区未收 | 交给选区逻辑，不弹两条小窗 |
| 粘贴 / 导出 | `<mark>` 带内联背景色，离开应用也有颜色 |
| 条目到 500 上限 | 后端原文报错，toast 展示 |
| 切到 PDF / 电子书再切回 | 每次打开都重贴，不依赖上一次的 DOM |

## 6. 验收标准

- 选中一段文字 → 小窗 → 选色，正文立刻带色，侧栏「划线」出现该条（章节名 = 最近标题）。
- 关闭文档再打开 → 划线仍在原文字上；颜色与笔记都在。
- 侧栏点该条 → 滚到位置并闪烁；点正文里的划线 → 可换色 / 删除。
- 导出 HTML 与打印稿里划线带颜色；导出文件不引用应用 CSS 也有颜色。
- 删除后重开不再出现。
- `npm run check` / `npm run smoke` / `npm run e2e` 全绿；smoke 新增「选区划线 → 重开还原 → 侧栏跳回 → 删除」用例。

## 7. 实施拆分

| ID | 任务 | 主要文件 | 依赖 |
| --- | --- | --- | --- |
| T1 | 偏移计算、绘制与清除、重贴钩子 | `reader/md-marks.js`、`reader/highlight.js` | — |
| T2 | 选区捕获、小窗复用、划线点击 | `reader/md-marks.js`、`reader/highlight-menu.js`（只读） | T1 |
| T3 | 打开流程接入 | `reader/open.js`、`styles.css` | T1 |
| T4 | 侧栏标签页、跳回与闪烁 | `reader/ctx.js`、`bind/reader.js`、`ctx-notes.js`（确认） | T2 |
| T5 | 文档与测试：README、usage §8、smoke 一用例 | `README.md`、`docs/usage.md`、`scripts/smoke-reader.mjs` | T1–T4 |

发布沿用现有节奏：`check` → `smoke` → `e2e` 全绿后一条 `feat(reader)` 提交，CI 升 0.1.49 并打 tag。
