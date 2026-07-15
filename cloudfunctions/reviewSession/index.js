// reviewSession 云函数 — v3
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

    // 查 learning + mastered 两个状态的词（复习页同时展示）
    const progressRes = await db.collection('user_word_progress').where({
      userId: OPENID,
      learnStatus: _.in(['learning', 'mastered'])
    }).limit(9999).get();

    let candidates = progressRes.data;

    if (candidates.length === 0) {
      return {
        code: 0,
        data: {
          wordQueue: [],
          message: '暂无需要复习的单词'
        }
      };
    }

    // 按 lastReviewDate 排序：
    // 第一优先级：从未复习过的，内部随机打乱
    const neverReviewed = candidates.filter(p => !p.lastReviewDate);
    shuffle(neverReviewed);

    // 第二优先级：按 lastReviewDate 升序（最久未复习的优先）
    const reviewed = candidates.filter(p => p.lastReviewDate);
    reviewed.sort((a, b) => (a.lastReviewDate || '').localeCompare(b.lastReviewDate || ''));
    const groupedByDate = {};
    for (const p of reviewed) {
      const dateKey = p.lastReviewDate || '';
      if (!groupedByDate[dateKey]) groupedByDate[dateKey] = [];
      groupedByDate[dateKey].push(p);
    }
    const shuffledReviewed = [];
    for (const dateKey of Object.keys(groupedByDate).sort()) {
      shuffle(groupedByDate[dateKey]);
      shuffledReviewed.push(...groupedByDate[dateKey]);
    }

    const sortedCandidates = [...neverReviewed, ...shuffledReviewed];

    // 全部返回，不限制数量
    const selected = sortedCandidates;

    // 从本地 JSON 查找单词详情
    const wordMap = {};
    for (const w of wordsData) {
      wordMap[w.word] = w;
    }

    const wordQueue = selected.map(p => ({
      wordId: p.wordId,
      word: wordMap[p.wordId]?.word || '',
      phonetic: wordMap[p.wordId]?.phonetic || '',
      partOfSpeech: wordMap[p.wordId]?.partOfSpeech || '',
      definition: wordMap[p.wordId]?.definition || '',
      learnStatus: p.learnStatus,
      reviewCount: p.reviewCount || 0,
      consecutiveForget: p.reviewConsecutiveForget || 0
    }));

    return { code: 0, data: { wordQueue } };
  } catch (err) {
    console.error(err);
    return { code: 50000, message: '服务器错误' };
  }
};
