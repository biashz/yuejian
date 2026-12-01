/**
 * 书架与导航的事件绑定：委托点击打开文档 / 收藏 / 移除、md 内链、
 * 图标栏导航、书架搜索与筛选、导入入口。
 */
import { $, $$ } from "../core/dom.js";
import { t } from "../i18n.js";
import { state } from "../core/session.js";
import { toast } from "../core/feedback.js";
import { scrollToHeading } from "../reader-md.js";
import { panes, activatePane, activePane } from "../reader/panes.js";
import { isLocalHref, resolveCrossTarget, pushCross, popCross, updateCrossBack } from "../reader/cross-link.js";
import { setView } from "../view.js";
import { renderLibrary, syncSelection } from "../shelf.js";
import { openBook } from "../reader/open.js";
import { importDocuments, removeBook, toggleFavorite } from "../actions.js";
import { openPalette } from "../palette.js";
import { openSettings } from "../preferences.js";
import { scheduleLibrarySearch, openHit } from "../library-search-ui.js";
import { removeAllMissing } from "../library-health.js";
import { openBookMenu } from "../book-menu.js";

/**
 * 跨文档跳转：目标按当前栏的文档目录解析成绝对路径，在书架里按路径找书。
 * 打开失败（文件缺失等）时 pane.book 会被清空，这里负责把压入的来源弹出，
 * 保证「返回」按钮不会指向一个没打开过的状态。
 */
async function openCrossDoc(pane, href) {
  if (!pane?.book) return;
  const target = resolveCrossTarget(pane, href);
  if (!target) {
    toast(t("toast.crossDocMissing"));
    return;
  }
  // 链接指回当前这份文档：只按锚点滚动，不进返回栈
  if (target.book.id === pane.book.id) {
    if (target.anchor) scrollToHeading(pane.scrollArea, target.anchor);
    return;
  }
  const from = pane.book.id;
  pushCross(pane, from);
  await openBook(target.book.id, pane, { cross: true, anchor: target.anchor });
  if (pane.book?.id !== target.book.id) popCross(pane);
  updateCrossBack(activePane());
}

export function bindShelfEvents() {
  // 文档打开 / 收藏 / 移除
  document.addEventListener("click", (event) => {
    const remove = event.target.closest("[data-remove]");
    if (remove) {
      event.stopPropagation();
      removeBook(remove.dataset.remove);
      return;
    }
    const star = event.target.closest("[data-star]");
    if (star) {
      event.stopPropagation();
      toggleFavorite(star.dataset.star);
      return;
    }
    const anchor = event.target.closest(".md-doc a[href]");
    if (anchor) {
      const href = anchor.getAttribute("href") || "";
      if (/^https?:/i.test(href)) {
        event.preventDefault();
        toast(t("toast.linkCopied", { url: href }));
        navigator.clipboard?.writeText(href).catch(() => {});
        return;
      }
      if (href.startsWith("#")) {
        event.preventDefault();
        const paneRoot = event.target.closest("[data-pane-root]");
        const area = paneRoot ? $(".scroll-area", paneRoot) : null;
        if (area) scrollToHeading(area, href.slice(1));
        return;
      }
      // 相对路径 / file:///：在书架里找目标书。找到就同栏打开并可返回；
      // 找不到只出一条提示，绝不把点击漏给 WebView 去整页跳转
      if (isLocalHref(href)) {
        event.preventDefault();
        const paneRoot = event.target.closest("[data-pane-root]");
        const pane = paneRoot ? panes[Number(paneRoot.dataset.paneRoot)] : activePane();
        openCrossDoc(pane, href);
        return;
      }
    }
    const hitRow = event.target.closest("[data-hit-book]");
    if (hitRow) {
      // 位置三件套原样交给调度层：按书的类型挑一个用
      openHit(hitRow.dataset.hitBook, {
        page: Number(hitRow.dataset.hitPage) || 0,
        line: Number(hitRow.dataset.hitLine) || 0,
        href: hitRow.dataset.hitHref || "",
      });
      return;
    }
    const bookEl = event.target.closest("[data-book]");
    if (bookEl) {
      // Ctrl/Cmd + 点击是「多选待归类」，不打开文档；其余情况维持原行为
      if ((event.ctrlKey || event.metaKey) && bookEl.matches(".book-row, .book-card")) {
        event.preventDefault();
        const id = bookEl.dataset.book;
        if (state.selected.has(id)) state.selected.delete(id);
        else state.selected.add(id);
        syncSelection();
        return;
      }
      if (state.selected.size) {
        state.selected.clear();
        syncSelection();
      }
      openBook(bookEl.dataset.book);
    }
  });

  // 书架右键：打开 / 收藏 / 重新定位 / 显示位置 / 移出
  document.addEventListener("contextmenu", (event) => {
    const el = event.target.closest(".book-row[data-book], .book-card[data-book]");
    if (!el) return;
    const book = state.books.find((item) => item.id === el.dataset.book);
    if (!book) return;
    event.preventDefault();
    openBookMenu(book, event.clientX, event.clientY);
  });

  // 导航
  $$(".rail-btn").forEach((button) => button.addEventListener("click", () => {
    const nav = button.dataset.nav;
    if (nav === "library") setView("library");
    if (nav === "reading") {
      if (state.currentId) {
        setView("reading");
      } else if (panes.some((pane) => pane.book)) {
        // 活动栏为空但另一栏有文档时，直接切到有文档的那一栏
        const opened = panes.find((pane) => pane.book);
        activatePane(opened.index, true);
        setView("reading");
      } else if (state.books.length) {
        openBook(state.books.slice().sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)[0].id);
      } else {
        toast(t("toast.emptyShelf"));
      }
    }
    if (nav === "search") openPalette();
    if (nav === "settings") openSettings();
  }));

  // 书架搜索与过滤
  $("#libSearch").addEventListener("input", (event) => {
    state.query = event.target.value.trim();
    renderLibrary();
    scheduleLibrarySearch();
  });
  $("#typeList").addEventListener("click", (event) => {
    const row = event.target.closest(".idx-row");
    if (!row) return;
    state.filter = row.dataset.filter;
    // 选完即收起：目录头自述结果，展开只是瞬时动作
    state.typeCollapsed = true;
    renderLibrary();
    // 分类 / 类型换了，正文命中的范围也跟着变
    scheduleLibrarySearch();
  });
  $("#statusList").addEventListener("click", (event) => {
    const row = event.target.closest(".idx-row");
    if (!row) return;
    state.status = row.dataset.status === "__all" ? null : row.dataset.status;
    // 与类型组同交互：选完即收起，目录头自述「状态 · 在读」
    state.statusCollapsed = true;
    renderLibrary();
    scheduleLibrarySearch();
  });

  // 失效汇总条：切换「只看失效」/ 一次清掉全部失效记录
  $("#healthBarView").addEventListener("click", () => {
    state.missingOnly = !state.missingOnly;
    renderLibrary();
    // 筛选范围变了，正文命中的范围跟着变
    scheduleLibrarySearch();
  });
  $("#healthBarRemove").addEventListener("click", () => removeAllMissing());

  // 导入
  ["#importBtn", "#importCta", "#emptyImport"].forEach((selector) => $(selector)?.addEventListener("click", () => importDocuments()));
}
