/**
 * Markdown 划线：选中正文 → 色板 → 落盘的是一条 `md1:起点-终点` 的位置。
 *
 * 位置用「渲染后正文的第几个字到第几个字」，不用 DOM 路径：浏览器会在 splitText /
 * normalize / 图片懒加载时改写节点结构，而文本顺序只由 Markdown 源与渲染器决定，
 * 重开同一份文件偏移就不变。画的时候按偏移把文字段包进 <mark>，包裹不增减文字，
 * 因此反复重贴、增删划线之间，偏移始终能互相比对。
 *
 * 小窗与颜色复用 highlight-menu：那套 UI 本来就不认识 CFI，只认字符串。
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

const PREFIX = "md1:";
const SPAN = /^md1:(\d+)-(\d+)$/;

/** 这本书里所有 Markdown 位置，按起点排好；看不懂的 cfi（电子书 CFI）跳过 */
function spansOf(pane) {
  const out = [];
  for (const item of listOf(pane)) {
    const hit = SPAN.exec(String(item.cfi || ""));
    if (!hit) continue;
    const start = Number(hit[1]);
    const end = Number(hit[2]);
    if (end > start) out.push({ item, start, end });
  }
  out.sort((a, b) => a.start - b.start || a.end - b.end);
  return out;
}

/** 起点前最近的标题文本；没有就留空，侧栏回退显示「正文」 */
function labelOf(pane, offset) {
  const root = pane.mdDoc;
  let label = "";
  for (const heading of pane.headingEls || []) {
    if (!root.contains(heading)) continue;
    const probe = document.createRange();
    probe.selectNodeContents(root);
    try {
      probe.setEnd(heading, 0);
    } catch {
      continue;
    }
    if (probe.toString().length <= offset) label = (heading.textContent || "").trim();
    else break;
  }
  return label;
}

/** 把这本书的 Markdown 划线整份重贴（幂等：先清再画） */
function paintMarkdownMarks(pane) {
  const root = pane?.mdDoc;
  if (!root || pane.doc?.kind !== "markdown") return;
  clearSpans(root, "mark.md-mark");
  let covered = -1;
  // 重叠不嵌套：后来者的起点落在已画区间里就跳过，记录还在，删掉先画的那条即恢复
  for (const { item, start, end } of spansOf(pane)) {
    if (start < covered) continue;
    if (wrapSpan(root, start, end, { className: "md-mark", cfi: item.cfi, color: colorValue(item.color) })) covered = end;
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

/** 拖选结束：算出位置并弹色板；选进了已有划线就弹那条的小窗 */
function captureSelection(pane, range) {
  const root = pane.mdDoc;
  const start = offsetAt(root, range.startContainer, range.startOffset);
  const end = offsetAt(root, range.endContainer, range.endOffset);
  if (start < 0 || end <= start) return;
  const text = String(range.toString() || "").replace(/\s+/g, " ").trim();
  if (!text) return;
  const at = pointOf(range, pane.scrollArea.getBoundingClientRect());
  const overlap = spansOf(pane).find((span) => start < span.end && end > span.start);
  if (overlap) {
    openItemMenu(pane, overlap.item, at);
    return;
  }
  const cfi = `${PREFIX}${start}-${end}`;
  const label = labelOf(pane, start);
  const selection = root.ownerDocument.getSelection();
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

/** 每栏绑一次；mdDoc 元素跨文档复用，标志挂在元素上防止重复绑定 */
function bindMarkdownMarks(pane) {
  const root = pane.mdDoc;
  if (!root || root.dataset.markBound === "1") return;
  root.dataset.markBound = "1";

  root.addEventListener("mouseup", () => {
    if (pane.doc?.kind !== "markdown" || !pane.book) return;
    const selection = root.ownerDocument.getSelection?.();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return;
    captureSelection(pane, range.cloneRange());
  });

  root.addEventListener("click", (event) => {
    const mark = event.target.closest?.("mark.md-mark");
    if (!mark) return;
    // 拖选结束时的 click 让位给选区逻辑，不再抢开第二条小窗
    const selection = root.ownerDocument.getSelection?.();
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

/** 侧栏点一条：滚到第一个片段并闪一下 */
function jumpToMark(pane, cfi) {
  const root = pane?.mdDoc;
  if (!root) return false;
  const marks = root.querySelectorAll(`mark.md-mark[data-hl-cfi="${CSS.escape(cfi)}"]`);
  if (!marks.length) return false;
  marks[0].scrollIntoView({ behavior: "smooth", block: "center" });
  marks.forEach((mark) => {
    mark.classList.add("is-flash");
    setTimeout(() => mark.classList.remove("is-flash"), 1400);
  });
  return true;
}

registerRepaint(paintMarkdownMarks);

export { paintMarkdownMarks, bindMarkdownMarks, jumpToMark };
