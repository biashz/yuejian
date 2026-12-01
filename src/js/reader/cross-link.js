/**
 * Markdown 跨文档链接：把相对 href 解析成书架里的目标书，并维护每栏的返回栈。
 * 本模块不 import open.js / panes.js（避免与打开链路成环），只做纯计算与按钮刷新。
 */
import { $ } from "../core/dom.js";
import { state } from "../core/session.js";
import { resolvePath } from "../reader-md.js";

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const MAX_STACK = 20;

function dirOf(path) {
  const value = String(path || "").replace(/\\/g, "/");
  const cut = value.lastIndexOf("/");
  return cut >= 0 ? value.slice(0, cut) : "";
}

/** 路径比对口径：反斜杠转正斜杠、折叠重复段、去尾斜杠、小写 */
function normalizeKey(path) {
  return String(path || "")
    .replace(/\\/g, "/")
    .replace(/\/{2,}/g, "/")
    .replace(/\/$/, "")
    .toLowerCase();
}

/** 非 http(s) 且非 # 的普通链接才可能是跨文档目标；mailto 等未知 scheme 不归这里管 */
function isLocalHref(href) {
  if (href.startsWith("#")) return false;
  return !SCHEME.test(href) || /^file:/i.test(href);
}

/**
 * 相对链接 → 书架里的目标书。
 * @returns {{ book: object, anchor: string } | null} 找不到书返回 null
 */
function resolveCrossTarget(pane, href) {
  let value = String(href || "").trim();
  if (!value || !isLocalHref(value)) return null;

  let anchor = "";
  const hashAt = value.indexOf("#");
  if (hashAt >= 0) {
    anchor = value.slice(hashAt + 1);
    value = value.slice(0, hashAt);
  }
  const queryAt = value.indexOf("?");
  if (queryAt >= 0) value = value.slice(0, queryAt);
  if (!value) return null;
  try {
    value = decodeURIComponent(value);
  } catch {
    /* 非法编码按原样解析，不命中就是不命中 */
  }

  const dir = pane?.doc?.dir || dirOf(pane?.book?.path);
  const key = normalizeKey(resolvePath(dir, value));
  const book = state.books.find((item) => normalizeKey(item.path) === key);
  return book ? { book, anchor } : null;
}

function pushCross(pane, id) {
  if (!pane || !id) return;
  const stack = pane.crossStack || (pane.crossStack = []);
  if (stack[stack.length - 1] === id) return;
  stack.push(id);
  if (stack.length > MAX_STACK) stack.shift();
}

function popCross(pane) {
  return pane?.crossStack?.pop() || null;
}

function clearCross(pane) {
  if (pane?.crossStack) pane.crossStack.length = 0;
}

/** 顶栏「返回上一文档」按钮只跟随活动栏 */
function updateCrossBack(pane) {
  const button = $("#crossBackBtn");
  if (!button) return;
  button.hidden = !(pane?.book && pane.crossStack?.length);
}

export { isLocalHref, resolveCrossTarget, pushCross, popCross, clearCross, updateCrossBack };
