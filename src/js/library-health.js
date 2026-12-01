/**
 * 书架健康：失效检测、重新定位与批量清理。
 *
 * 缺失状态只活在本次会话（`state.missingIds`），以磁盘现状为准：
 * 检查一次、重新定位或成功打开一份文件，都会把对应标记抹掉。
 * 这一层不发渲染指令的细节，只负责「状态 + 后端调用 + 提示」，画由 shelf.js 做。
 */
import { invoke } from "./api.js";
import { t } from "./i18n.js";
import { state } from "./core/session.js";
import { toast, askConfirm, askChoice } from "./core/feedback.js";
import { renderLibrary } from "./shelf.js";

/** 检查全架：只报告，不写入书架（见 Rust `check_books` 的取舍） */
async function checkLibrary({ quiet = false } = {}) {
  let health;
  try {
    health = await invoke("check_books");
  } catch (error) {
    toast(String(error));
    return null;
  }
  const missing = new Set(health.filter((item) => !item.exists).map((item) => item.id));
  const changed = health.filter((item) => item.exists && (item.sizeChanged || item.mtimeChanged)).length;
  state.missingIds = missing;
  if (!missing.size) state.missingOnly = false;
  renderLibrary();

  if (quiet) return { missing: missing.size, changed };
  toast(missing.size
    ? t("health.checked", { missing: missing.size, changed })
    : t("health.checkedClean", { count: health.length }));
  return { missing: missing.size, changed };
}

/** 打开失败后探测：文件不在则标记并弹缺失态。返回 true 表示「文件没了」，调用方不必再报原错误 */
async function reportMissing(book, { onRelocated } = {}) {
  if (!book) return false;
  let probe;
  try {
    probe = await invoke("verify_book", { id: book.id });
  } catch (_) {
    return false;
  }
  // 文件还在：是权限、占用或格式问题，交给各格式自己的错误路径
  if (probe?.exists) return false;
  state.missingIds.add(book.id);
  renderLibrary();
  showMissingDialog(book, { onRelocated });
  return true;
}

/** 打开成功时顺手抹掉旧标记：文件可能已经搬回来了 */
function clearMissing(id) {
  if (!state.missingIds.delete(id)) return false;
  // 汇总条与角标要跟着消失；正常情况下早已是空集，这里只在「自愈」时真正重绘
  renderLibrary();
  return true;
}

/** 缺失态弹层：重新定位 / 移除记录 / 取消。`onRelocated` 由打开失败路径传入，用于定位后重开 */
async function showMissingDialog(book, { onRelocated } = {}) {
  const choice = await askChoice({
    title: t("health.missingTitle"),
    eyebrow: t("health.missingEyebrow"),
    book: book.title,
    note: t("health.missingNote", { path: book.path }),
    okText: t("health.relocate"),
    extraText: t("health.removeRecord"),
    stamp: "i-x",
  });
  if (choice === "ok") await relocateBook(book.id, { onRelocated });
  else if (choice === "extra") await removeMissingRecord(book);
}

/**
 * 重新定位：选文件 → 后端改 path（id、进度、分类、书签、划线都保留）→ 刷新书架。
 * 不在书架上自动打开——用户可能只是在整理书架。打开失败路径会传 `onRelocated`。
 */
async function relocateBook(id, { onRelocated } = {}) {
  let picked;
  try {
    picked = await invoke("pick_one_file");
  } catch (error) {
    toast(String(error));
    return false;
  }
  if (!picked) return false;

  let updated;
  try {
    updated = await invoke("relocate_book", { id, path: picked });
  } catch (error) {
    toast(String(error));
    return false;
  }
  state.books = state.books.map((book) => (book.id === id ? updated : book));
  state.missingIds.delete(id);
  if (!state.missingIds.size) state.missingOnly = false;
  renderLibrary();
  toast(t("health.relocated", { title: updated.title }));
  onRelocated?.();
  return true;
}

/** 移除一条失效记录（只删记录，不碰原文件）；撤销走 restore_book 快照 */
async function removeMissingRecord(book) {
  try {
    state.books = await invoke("remove_book", { id: book.id });
  } catch (error) {
    toast(String(error));
    return false;
  }
  state.missingIds.delete(book.id);
  if (!state.missingIds.size) state.missingOnly = false;
  renderLibrary();
  toast(t("confirm.removed", { title: book.title }), {
    actionText: t("undo.action"),
    duration: 6000,
    onAction: () => restoreSnapshot(book),
  });
  return true;
}

/** 汇总条里的「移除全部」：一次确认、逐条删除、一次撤销全部 */
async function removeAllMissing() {
  const books = state.books.filter((book) => state.missingIds.has(book.id));
  if (!books.length) return false;
  const confirmed = await askConfirm({
    title: t("health.removeAllTitle"),
    eyebrow: t("health.removeAllEyebrow"),
    book: t("health.removeAllBook", { count: books.length }),
    note: t("health.removeAllNote"),
    okText: t("health.removeAllOk"),
  });
  if (!confirmed) return false;

  try {
    for (const book of books) {
      state.books = await invoke("remove_book", { id: book.id });
    }
  } catch (error) {
    toast(String(error));
    renderLibrary();
    return false;
  }
  state.missingIds.clear();
  state.missingOnly = false;
  renderLibrary();
  toast(t("health.removedAll", { count: books.length }), {
    actionText: t("undo.action"),
    duration: 6000,
    onAction: async () => {
      try {
        for (const book of books) await invoke("restore_book", { book });
        state.books = await invoke("get_library");
      } catch (error) {
        toast(String(error));
        return;
      }
      renderLibrary();
      toast(t("health.restoredAll", { count: books.length }));
    },
  });
  return true;
}

/** 撤销单条移除：与 actions.js 的 restoreBook 同一语义，这里只为不引入 actions → open 的依赖环 */
async function restoreSnapshot(book) {
  try {
    state.books = await invoke("restore_book", { book });
  } catch (error) {
    toast(String(error));
    return false;
  }
  // 恢复的记录不在「缺失」里；若正开着「只看失效」，留着会把刚救回来的书藏起来
  state.missingOnly = false;
  renderLibrary();
  toast(t("undo.restored", { title: book.title }));
  return true;
}

/** 在系统文件管理器里定位；文件没了就打开所在文件夹 */
async function revealBook(book) {
  try {
    await invoke("reveal_in_folder", { path: book.path });
  } catch (error) {
    toast(String(error));
  }
}

export { checkLibrary, reportMissing, clearMissing, showMissingDialog, relocateBook, removeMissingRecord, removeAllMissing, revealBook };
