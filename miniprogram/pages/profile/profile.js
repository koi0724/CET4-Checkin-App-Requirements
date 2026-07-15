// 我的页 - 个人信息与学习数据
const { userProfile } = require('../../utils/api')
const { getBeijingDate, getGreeting } = require('../../utils/util')
const app = getApp()

Page({
  data: {
    userInfo: {
      nickname: '加载中...',
      avatarUrl: '',
    },
    // 顶部导航
    greeting: '',
    todayStr: '',
    // 学习数据
    stats: {
      maxConsecutiveDays: 0,
      totalDays: 0,
      totalLearned: 0,
      totalMastered: 0
    },
    loading: true,
    // 详情弹窗
    showDetailModal: false,
    // 设置入口
    avatarText: '?'
  },

  onLoad() {
    // 设置顶部导航
    const userInfo = app.globalData.userInfo || wx.getStorageSync('userInfo') || {}
    this.setData({
      greeting: getGreeting(),
      nickname: userInfo.nickname || '同学',
      todayStr: getBeijingDate()
    })
    this.loadData()
  },

  onShow() {
    // 每次显示刷新数据（可能在设置页修改了信息）
    this.loadData()
  },

  loadData() {
    this.setData({ loading: true })
    userProfile.get().then(res => {
      const user = res || {}

      const firstChar = (user.nickname || '?').charAt(0).toUpperCase()

      this.setData({
        userInfo: {
          nickname: user.nickname || '用户',
          avatarUrl: user.avatarUrl || '',
          signature: user.signature || '这个人很懒，什么都没写~',
          email: user.qqEmail || ''
        },
        stats: {
          maxConsecutiveDays: user.maxConsecutiveDays || user.consecutiveDays || 0,
          totalDays: user.totalDays || 0,
          totalLearned: user.totalLearned || 0,
          totalMastered: user.totalMastered || 0
        },
        avatarText: firstChar
      })

      // 修复：如果头像还是 wxfile 临时路径，上传到云存储并更新数据库
      if (user.avatarUrl && user.avatarUrl.startsWith('wxfile')) {
        this.fixAvatarUrl(user.avatarUrl)
      }

      this.setData({ loading: false })
    }).catch(err => {
      console.error('获取用户信息失败', err)
      // 尝试从缓存读取
      const cached = wx.getStorageSync('userInfo')
      if (cached) {
        this.setData({
          userInfo: {
            nickname: cached.nickname || '用户',
            avatarUrl: cached.avatarUrl || '',
            signature: cached.signature || '这个人很懒，什么都没写~',
            email: cached.email || ''
          },
          loading: false
        })
      } else {
        this.setData({ loading: false })
      }
    })
  },

  // 修复：将 wxfile 临时头像上传到云存储并更新数据库
  fixAvatarUrl(filePath) {
    wx.cloud.uploadFile({
      cloudPath: `avatars/${Date.now()}.jpg`,
      filePath,
      success: (res) => {
        // 更新数据库
        userProfile.update({ avatarUrl: res.fileID }).catch(() => {})
        // 更新本地显示
        this.setData({ 'userInfo.avatarUrl': res.fileID })
      },
      fail: () => {
        // 上传失败就算了，维持原路径
      }
    })
  },

  // 点击头像/名片 - 显示详情弹窗
  onProfileTap() {
    this.setData({ showDetailModal: true })
  },

  // 关闭详情弹窗
  onCloseModal() {
    this.setData({ showDetailModal: false })
  },

  // 跳转到设置页
  goToSettings() {
    wx.navigateTo({ url: '/pages/settings/settings' })
  },

  // 退出登录
  onLogout() {
    const app = getApp()
    wx.showModal({
      title: '退出登录',
      content: '确定退出当前账号吗？',
      success: (res) => {
        if (res.confirm) {
          // 清缓存
          wx.removeStorageSync('userInfo')
          // 清全局
          app.globalData.userInfo = null
          app.globalData.userId = null
          app.globalData.isLoggedIn = false
          // 跳回登录页
          wx.reLaunch({ url: '/pages/login/login' })
        }
      }
    })
  }
})
