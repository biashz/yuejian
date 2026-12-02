/**
 * 阅读统计的纯计算：把「本地日期 → 秒数」的天表折算成总量、连续天数与近 30 天序列。
 * 不读 DOM、不落盘；`today` 由调用方传入，便于测试固定日期。
 */
const pad2 = (n) => String(n).padStart(2, "0");

/** 本地日历日键 YYYY-MM-DD。不能用 toISOString——那是 UTC，东八区晚上会差一天 */
function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * 连续阅读天数：从今天往前数；今天还没读但昨天读了，从昨天起算
 * （保留「昨天刚读完、今天还没打开」的连续感），否则为 0。
 */
function streakOf(days, today) {
  const cursor = new Date(`${today}T00:00:00`);
  if (!(Number(days[today]) > 0)) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  for (;;) {
    if (!(Number(days[dayKey(cursor)]) > 0)) break;
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

function summarize(days = {}, today = dayKey()) {
  const valid = days || {};
  let totalSeconds = 0;
  for (const seconds of Object.values(valid)) totalSeconds += Number(seconds) || 0;

  // 固定 30 格、右端是今天：天数不随记录多少漂移，位置才有「日历」的意义
  const cursor = new Date(`${today}T00:00:00`);
  const last30 = [];
  for (let i = 29; i >= 0; i -= 1) {
    const date = new Date(cursor);
    date.setDate(cursor.getDate() - i);
    const key = dayKey(date);
    last30.push({ day: key, seconds: Number(valid[key]) || 0 });
  }

  return {
    totalSeconds,
    todaySeconds: Number(valid[today]) || 0,
    streak: streakOf(valid, today),
    last30,
  };
}

export { dayKey, summarize };
