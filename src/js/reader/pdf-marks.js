/**
 * PDF 划线：选中一页文本层里的一串字 → 色板 → 落盘 `pdf1:<页>:<起>-<止>`。
 *
 * 偏移 = 该页 .textLayer 内按文档顺序拼接的纯文本长度。PDF 本身不变、pdf.js 对同一页
 * 的文字切分顺序也不变，所以缩放重绘、翻页回来再重开文件，偏移都还能对上。
 * 文本层是透明字盖在画布上，<mark> 只透出底色，不影响字形。
 *
 * 一页一个坐标域：跨页拖选直接不收——两页偏移没有共同起点，存下来必然错位。
 */
import { state } from "../core/session.js";
import { clamp } from "../core/dom.js";
import { offsetAt, clearSpans, wrapSpan, pointOf } from "./range-marks.js";
import { t } from "../i18n.js";
import { toast } from "../core/feedback.js";
import { openHighlightMenu } from "./highlight-menu.js";
import {
  addHighlight, find, listOf, recolor, registerRepaint, removeHighlight, setNote, colorValue,
} from "./highlight.js";

const SPAN = /^pdf1:(\d+):(\d+)-(\d+)$/;

/** 这本书里落在某一页的 PDF 位置，按起点排好 */
function spansOf(pane, pageNo) {
  const out = [];
  for (const item of listOf(pane)) {
    const hit = SPAN.exec(String(item.cfi || ""));
    if (!hit || Number(hit[1]) !== pageNo) continue;
    const start = Number(hit[2]);
    const end = Number(hit[3]);
    if (end > start) out.push({ item, start, end });
  }
  out.sort((a, b) => a.start - b.start || a.end - b.end);
  return out;
}

/** 页元素在阅读器里的页码；不是它管的页返回 0 */
function pageOf(pane, sheet) {
  const sheets = pane.reader?.sheets;
  const index = sheets ? sheets.indexOf(sheet) : -1;
  return index >= 0 ? index + 1 : 0;
}

/** 按偏移把某一页的划线贴到它的文本层上（幂等：先清再画） */
function paintSheet(pane, pageNo, sheet) {
  const layer = sheet?.querySelector(".textLayer");
  if (!layer) return;
  clearSpans(layer, "mark.pdf-mark");
  let covered = -1;
  for (const { item, start, end } of spansOf(pane, pageNo)) {
    if (start < covered) continue;
    if (wrapSpan(layer, start, end, { className: "pdf-mark", cfi: item.cfi, color: colorValue(item.color) })) covered = end;
  }
}

/** 页刚渲染完（含缩放重绘）：只补这一页 */
function paintPdfSheet(pane, pageNo, sheet) {
  if (pane?.doc?.kind !== "pdf") return;
  paintSheet(pane, pageNo, sheet);
}

/** 划线的增删改之后：把当前所有已渲染页重贴一遍 */
function paintPdfMarks(pane) {
  if (pane?.doc?.kind !== "pdf") return;
  for (const sheet of pane.pdfStack?.querySelectorAll(".pdf-sheet") || []) {
    const pageNo = pageOf(pane, sheet);
    if (pageNo) paintSheet(pane, pageNo, sheet);
  }
}

function copyText(text) {
  navigator.clipboard?.writeText(text)
    .then(() => toast(t("reader.hlCopied")))
    .catch((error) => toast(String(error)));
}

function refreshNotes() {
  // ctx.js 会 import 阅读器，静态引用会绕回本模块；侧栏只是顺带刷新，异步即可
  import("./ctx.js").then((mod) => {
    if (state.ctxTab === "notes") mod.renderCtx();
  }).catch(() => {});
}

/** 已有划线的小窗：换色 / 删除 / 改笔记 / 复制原文 */
function openItemMenu(pane, item, at) {
  const cfi = item.cfi;
  openHighlightMenu({
    x: at.x,
    y: at.y,
    color: item.color,
    removable: true,
    onPick: (color) => {
      recolor(pane, cfi, color).then(refreshNotes);
    },
    onRemove: () => {
      removeHighlight(pane, cfi).then(refreshNotes);
    },
    onCopy: () => copyText(item.text || ""),
    note: item.note || "",
    onNoteSave: (note) => {
      setNote(pane, cfi, note).then(refreshNotes);
    },
  });
}

/** 拖选结束：落在一页文本层里才算数；选了已有划线就弹那条的小窗 */
function captureSelection(pane, range) {
  const node = range.commonAncestorContainer;
  const element = node.nodeType === 1 ? node : node.parentElement;
  const sheet = element?.closest?.(".pdf-sheet");
  if (!sheet || !pane.pdfStack.contains(sheet)) return;
  const pageNo = pageOf(pane, sheet);
  const layer = sheet.querySelector(".textLayer");
  if (!pageNo || !layer) return;
  const start = offsetAt(layer, range.startContainer, range.startOffset);
  const end = offsetAt(layer, range.endContainer, range.endOffset);
  if (start < 0 || end <= start) return;
  const text = String(range.toString() || "").replace(/\s+/g, " ").trim();
  if (!text) return;
  const at = pointOf(range, pane.scrollArea.getBoundingClientRect());
  const overlap = spansOf(pane, pageNo).find((span) => start < span.end && end > span.start);
  if (overlap) {
    openItemMenu(pane, overlap.item, at);
    return;
  }
  const cfi = `pdf1:${pageNo}:${start}-${end}`;
  const label = t("reader.pageN", { page: pageNo });
  const selection = layer.ownerDocument.getSelection();
  const clearSelection = () => selection?.removeAllRanges?.();
  openHighlightMenu({
    x: at.x,
    y: at.y,
    onPick: (color) => {
      // 划完就收选区：原生选区那层灰压在新划的线上，看着像没上色
      clearSelection();
      addHighlight(pane, { cfi, text, color, label }).then((item) => {
        if (item) refreshNotes();
      });
    },
    onCopy: () => {
      clearSelection();
      copyText(text);
    },
    // 还没划线就先写笔记：保存时落一条默认黄色的划线，笔记跟着它走
    onNoteSave: (note) => {
      clearSelection();
      const existing = find(pane, cfi);
      const done = existing
        ? setNote(pane, cfi, note)
        : addHighlight(pane, { cfi, text, color: "amber", label, note });
      done.then(refreshNotes);
    },
  });
}

/** 每栏绑一次；回调里再核 doc.kind，切文档不会串味 */
function bindPdfMarks(pane) {
  const stack = pane.pdfStack;
  if (!stack || stack.dataset.markBound === "1") return;
  stack.dataset.markBound = "1";

  stack.addEventListener("mouseup", () => {
    if (pane.doc?.kind !== "pdf" || !pane.book) return;
    const selection = stack.ownerDocument.getSelection?.();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    if (!stack.contains(range.commonAncestorContainer)) return;
    captureSelection(pane, range.cloneRange());
  });

  stack.addEventListener("click", (event) => {
    const mark = event.target.closest?.("mark.pdf-mark");
    if (!mark) return;
    // 拖选结束时的 click 让位给选区逻辑，不再抢开第二条小窗
    const selection = stack.ownerDocument.getSelection?.();
    if (selection && !selection.isCollapsed) return;
    const item = find(pane, mark.dataset.hlCfi || "");
    if (!item) return;
    const rect = mark.getBoundingClientRect();
    openItemMenu(pane, item, {
      x: clamp(rect.left + rect.width / 2, 40, window.innerWidth - 40),
      y: clamp(rect.top, 60, window.innerHeight - 120),
    });
  });
}

/** 侧栏点一条：翻到那一页，等这页渲染出来画出划线，再滚到它并闪一下 */
function jumpToPdfMark(pane, cfi) {
  const hit = SPAN.exec(String(cfi || ""));
  if (!hit || !pane?.reader) return false;
  const pageNo = Number(hit[1]);
  pane.reader.goPage(pageNo, false);
  const sheet = pane.reader.sheets?.[pageNo - 1];
  if (!sheet) return false;
  const deadline = Date.now() + 3000;
  const tick = () => {
    const marks = sheet.querySelectorAll(`mark.pdf-mark[data-hl-cfi="${CSS.escape(cfi)}"]`);
    if (!marks.length) {
      if (Date.now() < deadline) setTimeout(tick, 80);
      return;
    }
    marks[0].scrollIntoView({ behavior: "smooth", block: "center" });
    marks.forEach((mark) => {
      mark.classList.add("is-flash");
      setTimeout(() => mark.classList.remove("is-flash"), 1400);
    });
  };
  tick();
  return true;
}

registerRepaint(paintPdfMarks);

export { paintPdfSheet, paintPdfMarks, bindPdfMarks, jumpToPdfMark };
