// learnSession 云函数 — v3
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

  try {
    const today = getBeijingDate();

    // 1. 查今日学习会话
    const sessionRes = await db.collection('learning_sessions').where({
      userId: OPENID,
      date: today,
      sessionType: 'learn'
    }).get();

    // 2. 有 in_progress → 恢复（过滤已掌握的词，只展示未掌握的）
    const inProgress = sessionRes.data.find(s => s.status === 'in_progress');
    if (inProgress) {
      const activeQueue = (inProgress.wordQueue || []).filter(w => !w.isMastered);
      inProgress.wordQueue = activeQueue;
      return { code: 0, data: inProgress };
    }

    // 3. 获取用户 dailyGoal
    const userRes = await db.collection('users').where({ openId: OPENID }).get();
    const dailyGoal = userRes.data.length > 0 ? (userRes.data[0].dailyGoal || 15) : 15;

    // 4. 查 user_word_progress 已有词（去重）
    const progressRes = await db.collection('user_word_progress').where({
      userId: OPENID
    }).get();
    const learnedIds = new Set(progressRes.data.map(p => p.wordId));

    // 5. 从未学词中随机取 dailyGoal 个
    const available = wordsData.filter(w => !learnedIds.has(w.word));
    const selected = shuffle(available).slice(0, dailyGoal);

    const wordQueue = selected.map(w => ({
      wordId: w.word,
      word: w.word,
      phonetic: w.phonetic || '',
      partOfSpeech: w.partOfSpeech || '',
      definition: w.definition || '',
      isMastered: false,
      rememberCount: 0
    }));

    // 6. 创建会话
    const sessionData = {
      userId: OPENID,
      date: today,
      sessionType: 'learn',
      status: 'in_progress',
      wordQueue,
      completedCount: 0,
      targetCount: wordQueue.length,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const res = await db.collection('learning_sessions').add({ data: sessionData });
    sessionData._id = res._id;

    return { code: 0, data: sessionData };
  } catch (err) {
    console.error(err);
    return { code: 50000, message: err.message || '服务器错误' };
  }
};
