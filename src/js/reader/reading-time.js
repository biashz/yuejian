/**
 * 阅读计时：只在「阅读视图 + 窗口可见 + 聚焦 + 当前栏有文档」时累计秒数，
 * 按本地日期分桶攒批，离开阅读视图 / 隐藏窗口 / 关闭页面时落盘。
 */
import { invoke } from "../api.js";
import { state } from "../core/session.js";
import { dayKey } from "../core/reading-stats.js";
import { activePane } from "./panes.js";

const TICK_MS = 15000;
/** 连续无输入超过这个时长，本跳不记：书开着人走了，不该算阅读 */
const IDLE_MS = 4 * 60 * 1000;
/** 单跳上限：系统睡眠醒来后 elapsed 可能是一夜，最多只补半分钟 */
const MAX_TICK_SECONDS = 30;
/** 攒满一分钟落一次盘；state.json 是整份重写，太碎没必要 */
const FLUSH_SECONDS = 60;

let timer = 0;
let wired = false;
let blurred = false;
let lastTick = 0;
let lastActivity = 0;
let pending = new Map();
let pendingSeconds = 0;

/**
 * 是否正在「读」：四个条件缺一不可。参数可注入，测试据此断言前台 / 后台守卫。
 */
function isCounting({
  view = state.view,
  hidden = document.visibilityState === "hidden",
  blurredNow = blurred,
  hasDoc = Boolean(activePane()?.book),
} = {}) {
  return view === "reading" && !hidden && !blurredNow && hasDoc;
}

/**
 * 记一段秒数到当前日桶。单次最多 30 秒（防补记），攒满 60 秒即落盘。
 * 返回实际计入的秒数。
 */
function creditSeconds(seconds, at = Date.now()) {
  const credit = Math.min(Math.max(Math.round(seconds), 0), MAX_TICK_SECONDS);
  if (!credit) return 0;
  const key = dayKey(new Date(at));
  pending.set(key, (pending.get(key) || 0) + credit);
  pendingSeconds += credit;
  if (pendingSeconds >= FLUSH_SECONDS) flushReadingTime();
  return credit;
}

/**
 * 把待落盘的分桶逐日上报。先并入会话镜像再发请求：切回书架那一帧
 * 渲染到的就是新数字。失败静默丢弃本批——统计不该打断阅读。
 */
function flushReadingTime() {
  if (!pendingSeconds) return Promise.resolve();
  const batch = [...pending];
  pending = new Map();
  pendingSeconds = 0;
  for (const [day, seconds] of batch) {
    state.stats.days[day] = (state.stats.days[day] || 0) + seconds;
  }
  return (async () => {
    // 逐日串行：命令返回整份天表，并发时后到的旧快照会覆盖先到的增量
    for (const [day, seconds] of batch) {
      try {
        const stats = await invoke("record_reading_time", { day, seconds });
        if (stats?.days) Object.assign(state.stats.days, stats.days);
      } catch (_) {
        /* 落盘失败不重试，也不提示 */
      }
    }
  })();
}

function tick() {
  const now = Date.now();
  const elapsed = now - lastTick;
  // 无论是否计数都推进基准，暂停期间的空档不能落到下一次计数里
  lastTick = now;
  if (!isCounting() || now - lastActivity > IDLE_MS) return;
  creditSeconds(elapsed / 1000, now);
}

function startReadingClock() {
  lastTick = Date.now();
  lastActivity = lastTick;
  if (!timer) timer = setInterval(tick, TICK_MS);
}

function stopReadingClock() {
  if (timer) {
    clearInterval(timer);
    timer = 0;
  }
  flushReadingTime();
}

/** 前后台与输入监听。显式调用一次（app 启动时），不在模块加载时偷偷挂侧效应 */
function initReadingClock() {
  if (wired) return;
  wired = true;
  const active = () => {
    lastActivity = Date.now();
  };
  ["pointerdown", "keydown", "wheel", "scroll"].forEach((name) =>
    document.addEventListener(name, active, { capture: true, passive: true })
  );
  document.addEventListener("visibilitychange", () => {
    lastTick = Date.now();
    if (document.visibilityState === "hidden") flushReadingTime();
    else lastActivity = lastTick;
  });
  window.addEventListener("blur", () => {
    blurred = true;
    flushReadingTime();
  });
  window.addEventListener("focus", () => {
    blurred = false;
    lastTick = Date.now();
    lastActivity = lastTick;
  });
  window.addEventListener("pagehide", () => flushReadingTime());
}

export {
  isCounting,
  creditSeconds,
  flushReadingTime,
  startReadingClock,
  stopReadingClock,
  initReadingClock,
};
