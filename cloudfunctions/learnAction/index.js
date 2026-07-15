// learnAction 云函数 — v3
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
  const { wordId, action } = event;
  if (!wordId || !action || !['remember', 'forget'].includes(action)) {
    return { code: 40020, message: '参数错误' };
  }

  try {
    const today = getBeijingDate();

    // 1. 查询当日学习会话
    const sessionRes = await db.collection('learning_sessions').where({
      userId: OPENID,
      date: today,
      sessionType: 'learn',
      status: 'in_progress'
    }).get();

    if (sessionRes.data.length === 0) {
      return { code: 40402, message: '会话不存在' };
    }

    const session = sessionRes.data[0];
    const queue = session.wordQueue || [];

    const wordIndex = queue.findIndex(w => w.wordId === wordId && !w.isMastered);

    if (wordIndex === -1) {
      return { code: 40010, message: '单词不在队列' };
    }

    const wordEntry = queue[wordIndex];
    let becomeLearning = false;

    // 2. 处理动作
    if (action === 'remember') {
      wordEntry.rememberCount = (wordEntry.rememberCount || 0) + 1;
      if (wordEntry.rememberCount >= 3) {
        wordEntry.isMastered = true;
        becomeLearning = true;
      }
    } else if (action === 'forget') {
      wordEntry.rememberCount = 0;
    }

    queue[wordIndex] = wordEntry;

    // 3. 同步到 user_word_progress
    const progressRes = await db.collection('user_word_progress').where({
      userId: OPENID,
      wordId: wordId
    }).get();

    if (progressRes.data.length > 0) {
      const updateData = {
        rememberCount: wordEntry.rememberCount,
        updatedAt: new Date()
      };
      if (wordEntry.isMastered) {
        updateData.learnStatus = 'learning';
      }
      await db.collection('user_word_progress').doc(progressRes.data[0]._id).update({
        data: updateData
      });
    } else {
      const progressData = {
        userId: OPENID,
        wordId: wordId,
        rememberCount: wordEntry.rememberCount || 0,
        learnStatus: wordEntry.isMastered ? 'learning' : 'new',
        reviewCount: 0,
        reviewConsecutiveForget: 0,
        lastReviewDate: '',
        createdAt: new Date(),
        updatedAt: new Date()
      };
      await db.collection('user_word_progress').add({
        data: progressData
      });
    }

    // 4. 词变 learning → 递增 totalLearned
    if (becomeLearning) {
      const userRes = await db.collection('users').where({ openId: OPENID }).get();
      if (userRes.data.length > 0) {
        await db.collection('users').doc(userRes.data[0]._id).update({
          data: {
            totalLearned: _.inc(1),
            updatedAt: new Date()
          }
        });
      }
    }

    // 5. 更新 session 的 completedCount
    const masteredCount = queue.filter(w => w.isMastered).length;

    // 6. 是否全部完成
    const allMastered = queue.every(w => w.isMastered);
    if (allMastered) {
      await db.collection('learning_sessions').doc(session._id).update({
        data: {
          status: 'completed',
          wordQueue: queue,
          completedCount: masteredCount,
          updatedAt: new Date()
        }
      });

      // 仅 session#1 完成时写 checkin_records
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

      return {
        code: 0,
        data: {
          completed: true,
          wordEntry,
          nextWord: null,
          message: '全部单词已学会！'
        }
      };
    }

    // 7. 选下一词（排除 recentWords）
    const recentCount = 5;
    const recentWordIds = queue.slice(-recentCount).map(w => w.wordId);
    const unmastered = queue.filter(w => !w.isMastered && !recentWordIds.includes(w.wordId));
    let nextWord = null;
    if (unmastered.length > 0) {
      nextWord = unmastered[0];
    } else {
      const allUnmastered = queue.filter(w => !w.isMastered);
      if (allUnmastered.length > 0) {
        nextWord = allUnmastered[0];
      }
    }

    await db.collection('learning_sessions').doc(session._id).update({
      data: {
        wordQueue: queue,
        completedCount: masteredCount,
        updatedAt: new Date()
      }
    });

    return {
      code: 0,
      data: {
        completed: false,
        wordEntry,
        nextWord
      }
    };
  } catch (err) {
    console.error(err);
    return { code: 50000, message: err.message || '服务器错误' };
  }
};
