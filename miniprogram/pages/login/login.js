// pages/login/login.js
// CET-4 单词打卡 - 登录页（一键微信登录）
const { login } = require('../../utils/api')

Page({
  data: {
    nickname: '',
    avatarUrl: '',
    showNickname: false,
    nicknameFocus: false,
    loading: false
  },

  onLoad() {
    const userInfo = wx.getStorageSync('userInfo')
    if (userInfo && userInfo.userId) {
      this.navigateToHome()
    }
  },

  // 微信头像选择完成后自动触发
  onChooseAvatar(e) {
    const { avatarUrl } = e.detail
    this.setData({ avatarUrl, showNickname: true })

    setTimeout(() => {
      this.setData({ nicknameFocus: true }, () => {
        setTimeout(() => {
          this.setData({ nicknameFocus: false })
          this.pollNickname()
        }, 200)
      })
    }, 300)
  },

  // 轮询读取昵称输入框的值
  pollNickname() {
    if (this.data.nickname || this.data.loading) return

    const query = wx.createSelectorQuery().in(this)
    query.select('.nickname-input').fields({ properties: ['value'] }, (res) => {
      const val = res && res.value ? res.value.trim() : ''
      if (val) {
        this.setData({ nickname: val })
        this.doLogin()
      } else {
        if (!this._pollCount) this._pollCount = 0
        this._pollCount++
        if (this._pollCount < 60) {
          this._pollTimer = setTimeout(() => this.pollNickname(), 200)
        }
      }
    }).exec()
  },

  // 备用事件
  onNicknameAuto(e) {
    const nickname = (e.detail.value || '').trim()
    if (nickname) {
      this.setData({ nickname })
      this.doLogin()
    }
  },
  onNicknameBlur(e) {
    const nickname = (e.detail.value || '').trim()
    if (nickname && !this.data.nickname) {
      this.setData({ nickname })
      this.doLogin()
    }
  },

  doLogin() {
    if (this.data.loading) return
    if (!this.data.avatarUrl || !this.data.nickname) return
    this.autoLogin()
  },

  async autoLogin() {
    if (this.data.loading) return
    this.setData({ loading: true })
    if (this._pollTimer) clearTimeout(this._pollTimer)

    try {
      wx.showLoading({ title: '登录中...', mask: true })

      // 如果是 wxfile 临时路径，先上传到云存储，否则下次打开就失效了
      let avatarUrl = this.data.avatarUrl
      if (avatarUrl && avatarUrl.startsWith('wxfile')) {
        const fileID = await this.uploadAvatar(avatarUrl)
        if (fileID) avatarUrl = fileID
      }

      const { code } = await wx.login()
      const result = await login(this.data.nickname, avatarUrl)

      const userInfo = {
        userId: result.userId || result._id,
        nickname: this.data.nickname,
        avatarUrl: avatarUrl,
        loginCode: code
      }

      wx.setStorageSync('userInfo', userInfo)

      const app = getApp()
      app.globalData.userInfo = userInfo
      app.globalData.userId = userInfo.userId
      app.globalData.isLoggedIn = true

      wx.hideLoading()
      this.navigateToHome()
    } catch (err) {
      wx.hideLoading()
      console.error('[login] 登录失败:', err)
      wx.showToast({
        title: err.message || '登录失败，请重试',
        icon: 'none',
        duration: 2000
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  // 上传头像到云存储，返回 cloud file ID
  uploadAvatar(filePath) {
    return new Promise((resolve) => {
      wx.cloud.uploadFile({
        cloudPath: `avatars/${Date.now()}.jpg`,
        filePath,
        success: (res) => resolve(res.fileID),
        fail: () => resolve(null) // 上传失败降级用原路径
      })
    })
  },

  navigateToHome() {
    wx.reLaunch({ url: '/pages/index/index' })
  },

  showAgreement() {
    wx.showModal({
      title: '用户协议',
      content: '欢迎使用每日单词打卡小程序。使用本服务即表示您同意遵守相关用户协议和隐私政策。',
      showCancel: false,
      confirmText: '知道了'
    })
  }
})
