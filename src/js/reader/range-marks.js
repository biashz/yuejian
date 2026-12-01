/**
 * 按文本偏移给 DOM 划线：Markdown 正文与 PDF 文本层共用同一套坐标口径。
 *
 * 偏移 = 从容器开头按文档顺序拼接的纯文本长度。包裹 <mark> 不增减文字，
 * 所以反复重贴、增删划线之间偏移始终能互相比对；容器换了渲染（缩放、重排）
 * 只要文字序列不变，偏移就还有效。
 */
import { clamp } from "../core/dom.js";

/** 容器开头到某个边界的字符数；边界不在容器里返回 -1 */
function offsetAt(root, container, offset) {
  if (!root.contains(container)) return -1;
  const probe = document.createRange();
  probe.selectNodeContents(root);
  try {
    probe.setEnd(container, offset);
  } catch {
    return -1;
  }
  return probe.toString().length;
}

/** 清掉指定标记；normalize 把切开的文本节点合回去，偏移重新从整块算 */
function clearSpans(root, selector) {
  root.querySelectorAll(selector).forEach((mark) => mark.replaceWith(...mark.childNodes));
  root.normalize();
}

/** 把一个区间按文本节点切成段，各段包一层 <mark>；返回是否画了至少一段 */
function wrapSpan(root, start, end, { className, cfi, color }) {
  const segments = [];
  let cursor = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const from = cursor;
    const to = cursor + node.nodeValue.length;
    cursor = to;
    if (to <= start || from >= end) continue;
    segments.push({ node, from: Math.max(start, from) - from, to: Math.min(end, to) - from });
  }
  // 段内切分不改变本段之前的文字长度，从后往前包，前面各段偏移仍然有效
  let painted = 0;
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const { node, from, to } = segments[i];
    if (from >= to || !node.nodeValue.length) continue;
    const range = document.createRange();
    range.setStart(node, from);
    range.setEnd(node, to);
    const mark = document.createElement("mark");
    mark.className = className;
    mark.dataset.hlCfi = cfi;
    // 颜色写内联：导出 HTML / 打印稿不带应用 CSS，也照样有色
    mark.style.backgroundColor = `${color}40`;
    range.surroundContents(mark);
    painted += 1;
  }
  return painted > 0;
}

/** Range 在视口里的位置；量不到就落在容器中间 */
function pointOf(range, fallbackBox) {
  const rect = range?.getBoundingClientRect?.();
  if (rect && (rect.width || rect.height)) {
    return {
      x: clamp(rect.left + rect.width / 2, 40, window.innerWidth - 40),
      y: clamp(rect.top, 60, window.innerHeight - 120),
    };
  }
  return { x: fallbackBox.left + fallbackBox.width / 2, y: fallbackBox.top + fallbackBox.height / 2 };
}

export { offsetAt, clearSpans, wrapSpan, pointOf };
