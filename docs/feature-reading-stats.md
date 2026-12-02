# 阅读统计 · 功能规划

> 目标：书架首页不只告诉你「存了多少」，还告诉你「读了多少、连着读了几天」。
> 一句话：**把已有的三个静态数字，换成一份真实的阅读账本。**

## 1. 背景与证据

- 首页现在的「统计」只有三个数字，且全部是静态派生：`statBooks = state.books.length`、`statReading = ratio ∈ (0.001, 0.999)`、`statPages = Σ pages`（[shelf.js:209](../src/js/shelf.js)）。没有一项反映「花了多少时间」。
- 进度落盘链路已存在且节流：`scheduleSave()` 900ms 去抖后 `flushProgress()` → `save_progress` 命令 → 整份 `state.json` 临时文件 + 原子 rename（[progress.js:17](../src/js/reader/progress.js)、[commands.rs:652](../src-tauri/src/commands.rs)、[store.rs:291](../src-tauri/src/store.rs)）。切回书架时 `setView` 也会主动 `flushProgress()`（[view.js:38](../src/js/view.js)）。
- 状态轴阈值统一在 `readingStatus()`：`ratio ≥ 0.999` 为读完（[status.js:9](../src/js/status.js)），本期的「读完」直接复用，不另立口径。
- 持久化结构可加字段：`AppState` 是容器级 `#[serde(default)]`，旧 `state.json` 缺新键时用默认值补齐（[store.rs:231](../src-tauri/src/store.rs)）。`Settings` 同理。
- 前端没有计时器：全库只有 `setInterval` 用于自动滚动 / 轮询，没有任何「阅读时长」概念；窗口 `blur` 只在拖拽与右键菜单里出现，没有全局的前后台判定。
- 首页 `hero-stats` 是一列右对齐数字，窄窗（≤960px）整体隐藏（[styles.css:694](../src/styles.css)、[styles.css:3028](../src/styles.css)），加数字的布局成本低。

## 2. 范围

### 2.1 本期做

1. **计时**：只在「阅读视图 + 窗口可见 + 窗口聚焦 + 当前栏有文档」时累计；失焦、切回书架、空闲超时即暂停，单次 tick 最多记 30 秒（防系统睡眠后一次性补记）。
2. **按日落盘**：前端按本地日历日 `YYYY-MM-DD` 分桶，攒批 60 秒或离开阅读视图时 flush；Rust 侧合并进 `state.json` 的新顶层 `stats`。
3. **首页统计改造**：`hero-stats` 换成 4 项——份文档 / 在读 / 读完 / 累计阅读（删除「总页数」：它把 PDF 页数与电子书、文本混在一个加法里，口径本身已经不成立）。
4. **近 30 天热力条**：`hero-stats` 下方一条 30 格细带，每格代表一天、深浅代表时长，悬停出「日期 · 时长」；右侧自述「连续 N 天」。无任何记录时整条隐藏，不占位。

### 2.2 本期不做（写下来，避免反复）

| 不做 | 理由 |
| --- | --- |
| 单本书阅读时长 / 每本明细 | 要展示就得有入口（书详情或新面板），本期不新增页面；日粒度已经足够回答「我最近读得怎么样」 |
| 年度报告 / 月度图表页 | 数据模型保留全部日键，以后加页面只是渲染问题，不需要改落盘格式 |
| 计时弹窗 / 「今日目标」提醒 | 统计是回顾，不是打卡工具；提醒属于通知体系，单独一版再谈 |
| 手动编辑或清空统计入口 | 误记的代价极小（一次 tick ≤ 30 秒），清空入口反而容易误触；需要时删 `data/state.json` 的 `stats` 键即可 |
| 统计同步 / 多设备合并 | 应用是单机单窗口，同步不在本版边界内 |
| 朗读 / 自动滚动单独计时规则 | 都是「窗口聚焦 + 阅读视图」，与普通阅读同规则，不特判 |

## 3. 数据模型：一处新增，向后兼容

`state.json` 顶层新增 `stats`：

```json
{
  "stats": {
    "days": { "2026-12-01": 1872, "2026-12-02": 640 }
  }
}
```

- Rust：`ReadingStats { days: BTreeMap<String, u64> }`，并入 `AppState`；`AppState` 的容器级 `serde(default)` 让旧文件直接读出空表，无迁移代码。
- 键是**本地**日历日（前端用本地时间格式化，Rust 只存字符串），值是秒。
- 写入时裁掉除最近 730 天以外的键：一份记录约 30 字节/天，两年不足 22KB，不需要更复杂的分层。
- 新增命令：
  - `get_stats()` → `ReadingStats`（启动时与 settings / books 一起拉取）。
  - `record_reading_time(day: String, seconds: u64)` → 合并累加 + 裁剪 + 落盘，返回最新 `ReadingStats`。
- 校验在边界：`day` 必须形如 `YYYY-MM-DD`（长度 10、数字与连字符位置固定），`seconds` 单次 ≤ 3600（前端正常最多 60，超出视为异常直接拒绝）。前端失败静默丢弃本批，不重试、不阻塞阅读。

## 4. 技术方案

### 4.1 Rust

| 文件 | 变更 |
| --- | --- |
| `store.rs` | 新增 `ReadingStats`；`AppState` 增加 `stats` 字段与默认值 |
| `commands.rs` | 新增 `get_stats`、`record_reading_time`（校验日期、单次上限、730 天裁剪） |
| `lib.rs` | 注册两个命令 |

### 4.2 前端

| 文件 | 变更 |
| --- | --- |
| `reader/reading-time.js`（新增） | 计时会话、按日攒批、flush；导出 `isCounting`、`creditSeconds`、`summarize`、`startReadingClock`、`stopReadingClock`、`flushReadingTime` |
| `core/session.js` | `state.stats = { days: {} }`（会话态镜像，渲染直接读） |
| `app.js` | 启动时 `get_stats` 并入 `Promise.all`（失败回落空表，不影响首屏） |
| `view.js` | `setView` 进阅读启动时钟、离开时 `flushReadingTime()` 后再 `renderLibrary()` |
| `shelf.js` | `renderStats` 改 4 项；新增 `renderReadingStrip()`（热力条 + 连续天数），无记录隐藏 |
| `index.html` | `hero-stats` 第四项；`hero-stats` 下方加 `reading-strip` 容器（默认 `hidden`） |
| `styles.css` | 热力条 30 格布局、四档深浅（0 / 1–15 / 16–45 / >45 分钟）、窄窗随 `hero-stats` 一起隐藏；`.reading-strip[hidden]{display:none}` |
| `i18n.js` | 新增：累计阅读 / 读完 / 连续 N 天 / 近 30 天 / 分钟·小时单位 / 日期提示（zh + en） |

关键实现：

- **会话开关**：`isCounting()` = `state.view === "reading"` && `document.visibilityState === "visible"` && `!blurred` && 活动栏有 `pane.book`。任一条件不满足 tick 直接跳过，不补记。
- **tick**：15 秒一次，`creditSeconds(Math.min(now - lastTick, 30_000) / 1000)`；`lastTick` 每次无条件刷新，避免暂停恢复后把整个空档算进去。
- **空闲**：捕获阶段监听 `pointerdown / keydown / wheel / scroll` 刷新 `lastActivity`；`now - lastActivity > 4 分钟` 时本 tick 不记，任何输入自动恢复。
- **按日分桶**：pending 是 `Map<day, seconds>`；tick 用当前本地日期作键，跨午夜自然分到两天。累计 ≥ 60 秒或收到 flush 请求时逐日调用 `record_reading_time`，成功后把秒数并入 `state.stats.days`（先落镜像再渲染，避免书架闪回旧数字）。
- **兜底 flush**：`visibilitychange` 转隐藏、`pagehide`、切回书架三处都 flush；失败静默。
- **汇总**：`summarize(days, todayKey)` 返回 `{ totalSeconds, todaySeconds, streak, last30 }`。连续天数从今天往前数；今天还没读但昨天读了，从昨天起算（保留「昨天读完」的连续感），否则为 0。
- **热力条**：固定 30 格（含今天，右端对齐今天），空格也画（低透明度），保证位置不随天数漂移；每格 `title` 给出日期与时长。无任何记录时整条 `hidden`。
- **渲染时机**：`renderLibrary` 内调用 `renderReadingStrip`；阅读中不渲染，回到书架时数字已经是 flush 后的最新值。

## 5. 边界与异常

| 情形 | 行为 |
| --- | --- |
| 窗口失焦 / 最小化 / 切到其他应用 | 立即暂停；恢复聚焦后从当前时刻续算，空档不计 |
| 长时间无输入（> 4 分钟） | 本 tick 不记；鼠标、键盘、滚轮任一动作恢复 |
| 系统睡眠 / 定时器被节流 | 单次 tick 上限 30 秒，醒来最多补记半分钟 |
| 跨午夜 | tick 按当时本地日期分桶，pending 中可同时存在两个日键 |
| 时区 / 夏令时变化 | 日期键按本地时间生成，不换算 UTC；旧键原样保留 |
| 时钟回拨 | 只会产生「更早」的日键，合并不冲突；连续天数按实际存在的键计算 |
| 双栏同开两份文档 | 一次会话只记一份时间，不因栏数翻倍 |
| 书架视图 / 无文档 | 不计时（`isCounting` 不通过） |
| 电子书朗读、自动滚动、PDF 缩放 | 均属聚焦阅读，照常计时，不特判 |
| 命令失败（磁盘只读等） | 本批静默丢弃，阅读不中断、不弹提示 |
| 旧 `state.json` 无 `stats` 键 | serde 默认空表，首启即正常 |
| 记录超过 730 天 | 写入时裁掉最旧的日键 |
| 日期串非法 / 单次秒数 > 3600 | 命令返回错误，前端丢弃本批 |

## 6. 验收标准

- 打开一份文档停留 ≥ 1 分钟，回到书架：累计阅读增加约 1 分钟（允许 ±15 秒），近 30 天最后一格加深。
- 阅读中切到其他应用 2 分钟再回来：这 2 分钟不计入。
- 切回书架、再打开文档，统计数字保持；关闭应用重开仍保持（`state.json` 的 `stats.days` 有今日键）。
- 读完一本书（`ratio ≥ 0.999`）后，首页「读完」+1；未读完不计。
- 无任何统计记录时，热力条整条隐藏；有记录后显示 30 格与「连续 N 天」。
- `npm run check` / `npm run smoke` / `npm run e2e` 全绿；smoke 新增：`get_stats` 桩渲染 4 项统计与热力条、`summarize` 的连续天数（今天有 / 只有昨天 / 断档三种）、`creditSeconds` 单次上限、`isCounting` 的前后台守卫。

## 7. 实施拆分

| ID | 任务 | 主要文件 | 依赖 |
| --- | --- | --- | --- |
| T1 | Rust：`ReadingStats`、两个命令、日期校验与 730 天裁剪、注册 | `store.rs`、`commands.rs`、`lib.rs` | — |
| T2 | 前端计时模块：会话判定、tick、空闲、按日攒批、flush、`summarize` | `reader/reading-time.js`、`core/session.js`、`view.js` | T1 |
| T3 | 首页呈现：4 项统计、热力条、样式、i18n、启动加载 | `shelf.js`、`index.html`、`styles.css`、`i18n.js`、`app.js` | T2 |
| T4 | 文档与测试：README、usage、product-spec、smoke 用例 | `README.md`、`docs/usage.md`、`docs/product-spec.md`、`scripts/smoke-reader.mjs` | T1–T3 |

发布沿用现有节奏：`check` → `smoke` → `e2e` 全绿后一条 `feat(library)` 提交，CI 升 0.1.49 并打 tag。
