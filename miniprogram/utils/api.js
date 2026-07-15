// 云函数调用封装
const callFunction = (name, data = {}) => {
  return new Promise((resolve, reject) => {
    wx.cloud.callFunction({
      name,
      data,
      success: res => {
        const result = res.result
        if (result.code === 0) {
          resolve(result.data)
        } else {
          reject({ code: result.code, message: result.message || '请求失败' })
        }
      },
      fail: err => {
        reject({ code: -1, message: '网络异常，请重试' })
      }
    })
  })
}

const login = (nickname, avatarUrl) => callFunction('login', { nickname, avatarUrl })

const userProfile = {
  get: () => callFunction('userProfile', { action: 'get' }),
  update: (data) => callFunction('userProfile', { action: 'update', ...data })
}

const learnSession = () => callFunction('learnSession')
const learnAction = (wordId, action) => callFunction('learnAction', { wordId, action })
const reviewSession = () => callFunction('reviewSession')
const reviewAction = (wordId, action) => callFunction('reviewAction', { wordId, action })
const checkin = (year, month) => callFunction('checkin', { year, month })

module.exports = {
  login,
  userProfile,
  learnSession,
  learnAction,
  reviewSession,
  reviewAction,
  checkin
}
