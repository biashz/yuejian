/**
 * 书架上的右键菜单：打开、收藏、重新定位、在文件夹中显示、移出书架。
 *
 * 为什么不用书架行上的常驻按钮：这五项里有三项是低频操作，钉在每一行会把
 * 「打开」挤到角落；右键是桌面阅读器的肌肉记忆，也不会让窄侧栏变拥挤。
 */
import { t } from "./i18n.js";
import { state } from "./core/session.js";
import { openBook } from "./reader/open.js";
import { removeBook, toggleFavorite } from "./actions.js";
import { relocateBook, removeMissingRecord, revealBook } from "./library-health.js";

let menuEl = null;
let cleanup = null;

function closeBookMenu() {
  menuEl?.remove();
  menuEl = null;
  cleanup?.();
  cleanup = null;
}

/** 在指针位置弹出，越界时翻到内侧 */
function openBookMenu(book, x, y) {
  closeBookMenu();
  const missing = state.missingIds.has(book.id);
  const item = (act, icon, label, danger = false) => `
    <button class="book-menu-item ${danger ? "is-danger" : ""}" data-act="${act}" role="menuitem">
      <svg class="ic"><use href="#i-${icon}"/></svg><span>${label}</span>
    </button>`;

  const el = document.createElement("div");
  el.className = "book-menu";
  el.setAttribute("role", "menu");
  // 失效的书把「重新定位」放在第二项——它就是这个菜单存在的理由
  el.innerHTML = item("open", "book-open", t("palette.open"))
    + (missing
      ? item("relocate", "refresh", t("health.relocate"))
      : item("star", "star", book.favorite ? t("library.unfavorite") : t("library.favorite")))
    + item("reveal", "folder", t("health.reveal"))
    + `<span class="book-menu-sep"></span>`
    + item("remove", "trash", missing ? t("health.removeRecord") : t("confirm.ok"), true);
  document.body.appendChild(el);

  // 先量再定位：渲染前量不到尺寸
  const { width, height } = el.getBoundingClientRect();
  const pad = 8;
  el.style.left = `${Math.max(pad, Math.min(x, window.innerWidth - width - pad))}px`;
  el.style.top = `${Math.max(pad, Math.min(y, window.innerHeight - height - pad))}px`;
  menuEl = el;

  const onPick = (event) => {
    const button = event.target.closest("[data-act]");
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    closeBookMenu();
    switch (button.dataset.act) {
      case "open": return openBook(book.id);
      case "star": return toggleFavorite(book.id);
      case "relocate": return relocateBook(book.id);
      case "reveal": return revealBook(book);
      case "remove": return missing ? removeMissingRecord(book) : removeBook(book.id);
    }
  };
  const onOutside = (event) => {
    if (!event.target.closest(".book-menu")) closeBookMenu();
  };
  const onKey = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeBookMenu();
    }
  };
  el.addEventListener("click", onPick);
  // 捕获阶段收外点：列表行自己的 click 会立刻打开文档，等到冒泡就晚了
  document.addEventListener("pointerdown", onOutside, true);
  document.addEventListener("keydown", onKey, true);
  window.addEventListener("blur", closeBookMenu);
  window.addEventListener("resize", closeBookMenu);
  cleanup = () => {
    document.removeEventListener("pointerdown", onOutside, true);
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("blur", closeBookMenu);
    window.removeEventListener("resize", closeBookMenu);
  };
}

export { openBookMenu, closeBookMenu };
