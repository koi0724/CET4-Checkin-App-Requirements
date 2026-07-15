// userProfile 云函数 — v3
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
const wordsData = require('./data/cet4-words.json');

function getBeijingDate() {
  const now = new Date();
  return new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) {
    return { code: 40101, message: '未登录' };
  }
  const { action } = event;

  try {
    const userRes = await db.collection('users').where({ openId: OPENID }).get();
    if (userRes.data.length === 0) {
      return { code: 40401, message: '用户不存在' };
    }
    const userId = userRes.data[0]._id;

    if (action === 'get') {
      // 从 checkin_records 实时统计打卡天数
      const checkinRes = await db.collection('checkin_records').where({
        userId: OPENID
      }).get();
      const uniqueDates = [...new Set(checkinRes.data.map(c => c.date))];
      const totalDays = uniqueDates.length;
      const userData = userRes.data[0];
      userData.totalDays = totalDays;
      return { code: 0, data: userData };
    } else if (action === 'update') {
      const updateData = { updatedAt: new Date() };
      if (event.nickname !== undefined) updateData.nickname = event.nickname;
      if (event.avatarUrl !== undefined) updateData.avatarUrl = event.avatarUrl;
      if (event.qqEmail !== undefined) updateData.qqEmail = event.qqEmail;
      if (event.signature !== undefined) updateData.signature = event.signature;
      if (event.dailyGoal !== undefined) {
        const newGoal = parseInt(event.dailyGoal);
        if (newGoal < 1 || newGoal > 100) {
          return { code: 40021, message: '任务量非法' };
        }
        const oldGoal = userRes.data[0].dailyGoal || 15;
        updateData.dailyGoal = newGoal;

        // 检查当日是否有 in_progress 的学习会话，执行队列调整
        const today = getBeijingDate();
        const sessionRes = await db.collection('learning_sessions').where({
          userId: OPENID,
          date: today,
          status: 'in_progress'
        }).get();

        if (sessionRes.data.length > 0) {
          const session = sessionRes.data[0];
          let queue = session.wordQueue || [];

          if (newGoal < oldGoal) {
            // 减小 dailyGoal: 已学会数 >= newGoal 则直接完成打卡
            const masteredCount = queue.filter(w => w.isMastered).length;
            if (masteredCount >= newGoal) {
              await db.collection('learning_sessions').doc(session._id).update({
                data: { status: 'completed', updatedAt: new Date() }
              });
              // 写入打卡记录（仅当日未打卡时）
              const existingCheckin = await db.collection('checkin_records').where({
                userId: OPENID,
                date: today
              }).get();
              if (existingCheckin.data.length === 0) {
                await db.collection('checkin_records').add({
                  data: {
                    userId: OPENID,
                    date: today,
                    createdAt: new Date()
                  }
                });
              }
              // 更新 users 统计（totalLearned 已由 learnAction 逐词计数，不再重复加）
              await db.collection('users').doc(userId).update({
                data: {
                  updatedAt: new Date()
                }
              });
            } else {
              const mastered = queue.filter(w => w.isMastered);
              const unmastered = queue.filter(w => !w.isMastered);
              unmastered.sort((a, b) => (b.rememberCount || 0) - (a.rememberCount || 0));
              const need = newGoal - masteredCount;
              const selected = unmastered.slice(0, need);
              const newQueue = [...mastered, ...selected];
              await db.collection('learning_sessions').doc(session._id).update({
                data: { wordQueue: newQueue, updatedAt: new Date() }
              });
            }
          } else if (newGoal > oldGoal) {
            // 增大 dailyGoal: 从本地 JSON 中选未学词补充
            const addCount = newGoal - oldGoal;
            const currentIds = queue.map(w => w.wordId);
            const progressRes = await db.collection('user_word_progress').where({
              userId: OPENID
            }).get();
            const learnedIds = progressRes.data.map(p => p.wordId);
            const excludeSet = new Set([...currentIds, ...learnedIds]);
            const available = wordsData.filter(w => !excludeSet.has(w.word));
            const selected = shuffle(available).slice(0, addCount);
            const newWords = selected.map(w => ({
              wordId: w.word,
              isMastered: false,
              rememberCount: 0,
              isDifficult: false
            }));
            const finalQueue = [...queue, ...newWords];
            await db.collection('learning_sessions').doc(session._id).update({
              data: { wordQueue: finalQueue, updatedAt: new Date() }
            });
          }
        }
      }
      await db.collection('users').doc(userId).update({ data: updateData });
      const updatedUser = await db.collection('users').doc(userId).get();
      return { code: 0, data: updatedUser.data };
    } else {
      return { code: 40020, message: '参数错误' };
    }
  } catch (err) {
    console.error(err);
    return { code: 50000, message: err.message || '服务器错误' };
  }
};
