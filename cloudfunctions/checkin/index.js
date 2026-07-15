// checkin 云函数
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

function getBeijingDate() {
  const now = new Date();
  return new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) {
    return { code: 40101, message: '未登录' };
  }
  const { year, month } = event;
  if (!year || !month) {
    return { code: 40020, message: '参数错误' };
  }

  try {
    // 查询当月打卡记录
    const monthStr = `${year}-${String(month).padStart(2, '0')}`;
    const nextMonth = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;

    const checkinRes = await db.collection('checkin_records').where({
      userId: OPENID,
      date: _.gte(monthStr + '-01').and(_.lt(nextMonth + '-01'))
    }).get();

    const checkedDates = checkinRes.data.map(c => parseInt(c.date.split('-')[2], 10));

    // 实时计算连续打卡天数（从最近一次打卡倒推）和总天数（从实际记录算）
    const allCheckins = await db.collection('checkin_records')
      .where({ userId: OPENID })
      .orderBy('date', 'desc')
      .limit(9999)
      .get();
    const uniqueDates = [...new Set(allCheckins.data.map(c => c.date))].sort().reverse();
    const totalDays = uniqueDates.length;
    let consecutiveDays = 0;
    if (uniqueDates.length > 0) {
      let expectedDate = uniqueDates[0];
      for (const date of uniqueDates) {
        if (date === expectedDate) {
          consecutiveDays++;
          const d = new Date(expectedDate + 'T00:00:00+08:00');
          d.setDate(d.getDate() - 1);
          expectedDate = d.toISOString().slice(0, 10);
        } else {
          break;
        }
      }
    }

    // 当日打卡状态
    const today = getBeijingDate();
    const todayCheckin = await db.collection('checkin_records').where({
      userId: OPENID,
      date: today
    }).get();
    const todayChecked = todayCheckin.data.length > 0;

    // 查询 users 统计（其他统计）
    const userRes = await db.collection('users').where({ openId: OPENID }).get();
    let totalLearned = 0;
    let totalMastered = 0;
    let maxConsecutiveDays = 0;

    // 从全部打卡记录中扫描历史上最长连续天数
    if (uniqueDates.length > 0) {
      // uniqueDates是降序的，手动升序排列
      const sorted = uniqueDates.slice().sort((a, b) => a.localeCompare(b));
      let best = 1;
      let cur = 1;
      for (let i = 1; i < sorted.length; i++) {
        const prevDate = new Date(sorted[i - 1]);
        const currDate = new Date(sorted[i]);
        const dayDiff = (currDate - prevDate) / (1000 * 60 * 60 * 24);
        if (dayDiff === 1) {
          cur++;
        } else {
          if (cur > best) best = cur;
          cur = 1;
        }
      }
      if (cur > best) best = cur;
      maxConsecutiveDays = best;
    }

    if (userRes.data.length > 0) {
      const user = userRes.data[0];
      totalLearned = user.totalLearned || 0;
      totalMastered = user.totalMastered || 0;

      // 将扫描结果写入数据库，不依赖旧值
      if (maxConsecutiveDays !== user.maxConsecutiveDays) {
        await db.collection('users').doc(user._id).update({
          data: { maxConsecutiveDays }
        });
      }
    }

    return {
      code: 0,
      data: {
        checkedDates,
        todayChecked,
        consecutiveDays,
        maxConsecutiveDays,
        totalDays,
        totalLearned,
        totalMastered
      }
    };
  } catch (err) {
    console.error(err);
    return { code: 50000, message: err.message || '服务器错误' };
  }
};
