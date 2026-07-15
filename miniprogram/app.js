// app.js
App({
  globalData: {
    userInfo: null,
    userId: null,
    today: '',
    isLoggedIn: false,
    cloudReady: false
  },

  onLaunch() {
    // 初始化云开发
    wx.cloud.init({
      env: 'cloud1-d5gxue9gw4356a051',
      traceUser: true,
      success: () => {
        console.log('✅ 云开发初始化成功')
        this.globalData.cloudReady = true
      },
      fail: err => {
        console.error('❌ 云开发初始化失败:', err)
      }
    })

    // 获取今日日期（北京时间）
    const now = new Date()
    const beijingDate = new Date(now.getTime() + 8 * 60 * 60 * 1000)
    this.globalData.today = beijingDate.toISOString().slice(0, 10)

    // 检查登录状态
    const userInfo = wx.getStorageSync('userInfo')
    if (userInfo && userInfo.userId) {
      this.globalData.userInfo = userInfo
      this.globalData.userId = userInfo.userId
      this.globalData.isLoggedIn = true
    }
  },

  getToday() {
    if (!this.globalData.today) {
      const now = new Date()
      const beijingDate = new Date(now.getTime() + 8 * 60 * 60 * 1000)
      this.globalData.today = beijingDate.toISOString().slice(0, 10)
    }
    return this.globalData.today
  }
})
