/**
 * 阅笺 · 应用入口
 * 书架（Rust 持久化）→ 打开文档 → PDF（pdf.js）/ Markdown（comrak）阅读
 *
 * 只负责装配：读取数据、应用设置、绑定事件，业务逻辑分散在同目录各模块。
 */
import { $ } from "./core/dom.js";
import { invoke, isTauri } from "./api.js";
import { t, setLanguage, applyDom } from "./i18n.js";
import { DEFAULT_SETTINGS } from "./core/constants.js";
import { state } from "./core/session.js";
import { toast } from "./core/feedback.js";
import { initPanes, applySplitState } from "./reader/panes.js";
import { initReadingClock } from "./reader/reading-time.js";
import { applySettings, syncSettingsUI, setTheme } from "./preferences.js";
import { bind } from "./bind/index.js";
import { renderLibrary } from "./shelf.js";
import { setView, syncWindowTitle } from "./view.js";
import { renderUpdateUI, initUpdate } from "./update-ui.js";
import { initFonts } from "./reader/fonts.js";

/* ---------------- 启动 ---------------- */
async function boot() {
  $("#emptyLibrary").hidden = true;
  applySettings();
  initPanes();
  initReadingClock();

  if (!isTauri) {
    setLanguage(state.settings.language);
    applyDom();
    applySplitState();
    renderLibrary();
    bind();
    setView("library");
    renderUpdateUI();
    toast(t("toast.desktopOnly"));
    return;
  }

  try {
    const [settings, books, categories, stats] = await Promise.all([
      invoke("get_settings"),
      invoke("get_library"),
      invoke("get_categories"),
      // 统计不是首屏关键路径：读不到就按空表继续，别让整个书架跟着失败
      invoke("get_stats").catch(() => null),
    ]);
    state.settings = { ...DEFAULT_SETTINGS, ...(settings || {}) };
    state.books = books || [];
    state.categories = categories || [];
    state.stats = stats?.days ? stats : { days: {} };
  } catch (error) {
    toast(t("toast.loadFailed", { error }));
  }

  // 语言必须在其余渲染之前落地：后续动态文案都依赖当前语言
  setLanguage(state.settings.language);
  applyDom();
  syncWindowTitle();
  setTheme(state.settings.theme, true);
  applySettings();
  syncSettingsUI();
  applySplitState();
  bind();
  renderLibrary();
  setView("library");
  initUpdate();
  // 已下载字体登记在 data/fonts：不阻塞首屏，读到之后版式面板与正文样式自然会用上
  initFonts();
}

boot();

