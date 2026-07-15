// reviewAction 云函数 — v3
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

    // 查询 user_word_progress
    const progressRes = await db.collection('user_word_progress').where({
      userId: OPENID,
      wordId: wordId
    }).get();

    if (progressRes.data.length === 0) {
      return { code: 40401, message: '该单词进度不存在' };
    }

    const progress = progressRes.data[0];
    const isMastered = progress.learnStatus === 'mastered';

    if (action === 'remember') {
      if (isMastered) {
        // mastered 词记住 → 只更新 lastReviewDate，其他不变
        await db.collection('user_word_progress').doc(progress._id).update({
          data: {
            lastReviewDate: today,
            updatedAt: new Date()
          }
        });
      } else {
        // learning 词记住 → reviewCount++，≥2 变 mastered
        const reviewCount = (progress.reviewCount || 0) + 1;
        const updateData = {
          lastReviewDate: today,
          reviewCount: reviewCount,
          updatedAt: new Date()
        };

        if (reviewCount >= 2) {
          updateData.learnStatus = 'mastered';

          // 递增 totalMastered
          const userRes = await db.collection('users').where({ openId: OPENID }).get();
          if (userRes.data.length > 0) {
            await db.collection('users').doc(userRes.data[0]._id).update({
              data: {
                totalMastered: _.inc(1),
                updatedAt: new Date()
              }
            });
          }
        }

        await db.collection('user_word_progress').doc(progress._id).update({
          data: updateData
        });
      }
    } else if (action === 'forget') {
      if (isMastered) {
        // mastered 词忘记 → reviewCount=0，累加 reviewConsecutiveForget
        // ≥3 次 → 打回 learning
        const newForgetCount = (progress.reviewConsecutiveForget || 0) + 1;
        let learnStatus = 'mastered';
        let totalMasteredChange = 0;

        if (newForgetCount >= 3) {
          learnStatus = 'learning';
          totalMasteredChange = -1; // 后续减 1
        }

        await db.collection('user_word_progress').doc(progress._id).update({
          data: {
            reviewCount: 0,
            reviewConsecutiveForget: learnStatus === 'learning' ? 0 : newForgetCount,
            learnStatus: learnStatus,
            lastReviewDate: today,
            updatedAt: new Date()
          }
        });

        // totalMastered 递减
        if (totalMasteredChange < 0) {
          const userRes = await db.collection('users').where({ openId: OPENID }).get();
          if (userRes.data.length > 0) {
            const user = userRes.data[0];
            const newTotal = Math.max(0, (user.totalMastered || 0) - 1);
            await db.collection('users').doc(user._id).update({
              data: {
                totalMastered: newTotal,
                updatedAt: new Date()
              }
            });
          }
        }
      } else {
        // learning 词忘记 → 只清 reviewCount，不记任何 forget
        await db.collection('user_word_progress').doc(progress._id).update({
          data: {
            reviewCount: 0,
            lastReviewDate: today,
            updatedAt: new Date()
          }
        });
      }
    }

    return { code: 0, data: { success: true } };
  } catch (err) {
    console.error(err);
    return { code: 50000, message: '服务器错误' };
  }
};
