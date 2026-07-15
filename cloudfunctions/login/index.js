// login 云函数 — v3 (debug)
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext();
  console.log('[login] OPENID:', OPENID, 'event:', JSON.stringify(event));

  if (!OPENID) {
    return { code: 40101, message: '未登录' };
  }
  const { nickname, avatarUrl } = event;

  try {
    const userRes = await db.collection('users').where({ openId: OPENID }).get();
    console.log('[login] 查用户结果:', JSON.stringify(userRes.data.length > 0 ? { _id: userRes.data[0]._id, nickname: userRes.data[0].nickname } : '不存在'));
    const now = new Date();

    if (userRes.data.length > 0) {
      const userId = userRes.data[0]._id;
      const updateData = { updatedAt: now };
      if (nickname !== undefined) updateData.nickname = nickname;
      if (avatarUrl !== undefined) updateData.avatarUrl = avatarUrl;
      await db.collection('users').doc(userId).update({ data: updateData });
      const updated = await db.collection('users').doc(userId).get();
      console.log('[login] 用户已存在，更新成功');
      return { code: 0, data: updated.data };
    } else {
      const newUser = {
        openId: OPENID,
        nickname: nickname || '',
        avatarUrl: avatarUrl || '',
        qqEmail: '',
        signature: '',
        dailyGoal: 15,
        totalDays: 0,
        consecutiveDays: 0,
        totalLearned: 0,
        totalMastered: 0,
        createdAt: now,
        updatedAt: now
      };
      console.log('[login] 准备创建新用户:', JSON.stringify(newUser));
      const res = await db.collection('users').add({ data: newUser });
      console.log('[login] 创建成功, _id:', res._id);
      newUser._id = res._id;
      return { code: 0, data: newUser };
    }
  } catch (err) {
    console.error('[login] 异常:', err);
    return { code: 50000, message: '服务器错误: ' + err.message };
  }
};
