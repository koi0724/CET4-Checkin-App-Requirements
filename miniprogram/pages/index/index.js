// pages/index/index.js
// CET-4 单词打卡 - 首页
const { getBeijingDate, getGreeting, formatDate } = require('../../utils/util')
const { checkin, learnSession, reviewSession } = require('../../utils/api')

Page({
  data: {
    greeting: '你好',
    nickname: '',
    // 日历数据
    currentYear: new Date().getFullYear(),
    currentMonth: new Date().getMonth() + 1,
    calendarDays: [],
    checkedDates: [],
    todayStr: '',
    // 统计
    consecutiveDays: 0,
    maxConsecutiveDays: 0,
    totalWords: 0,
    totalCheckins: 0,
    // 今日打卡
    hasCheckedInToday: false,
    reviewCount: 0,
    isCheckingIn: false
  },

  onLoad() {
    // 获取用户信息
    const app = getApp()
    const userInfo = app.globalData.userInfo || wx.getStorageSync('userInfo') || {}
    const today = getBeijingDate()
    
    this.setData({
      greeting: getGreeting(),
      nickname: userInfo.nickname || '同学',
      todayStr: today
    })

    // 初始化日历
    const now = new Date()
    this.setData({
      currentYear: now.getFullYear(),
      currentMonth: now.getMonth() + 1
    })

    this.loadCheckinData()
  },

  onShow() {
    // 刷新复习数量
    this.loadReviewCount()
    // 刷新打卡状态
    this.loadCheckinData()
  },

  // 加载打卡数据
  async loadCheckinData() {
    try {
      const { currentYear, currentMonth } = this.data
      const data = await checkin(currentYear, currentMonth)

      if (data) {
        const checkedDates = data.checkedDates || data.dates || []
        this.setData({
          checkedDates,
          consecutiveDays: data.consecutiveDays || 0,
          maxConsecutiveDays: data.maxConsecutiveDays || 0,
          totalWords: data.totalLearned || 0,
          totalCheckins: data.totalDays || 0,
          hasCheckedInToday: data.todayChecked
        })
      }

      // 生成日历视图
      this.generateCalendar()
    } catch (err) {
      console.error('加载打卡数据失败:', err)
      // 生成空日历
      this.generateCalendar()
    }
  },

  // 生成日历网格
  generateCalendar() {
    const { currentYear, currentMonth, checkedDates } = this.data
    const today = new Date()
    const todayDay = today.getDate()
    const isCurrentMonth = today.getFullYear() === currentYear && (today.getMonth() + 1) === currentMonth

    // 获取当月天数
    const daysInMonth = new Date(currentYear, currentMonth, 0).getDate()
    // 当月1号是星期几 (0=周日, 1=周一...)
    const firstDayOfWeek = new Date(currentYear, currentMonth - 1, 1).getDay()
    
    const calendarDays = []
    
    // 添加空白占位
    for (let i = 0; i < firstDayOfWeek; i++) {
      calendarDays.push({ day: 0, isEmpty: true })
    }

    // 添加日期
    for (let d = 1; d <= daysInMonth; d++) {
      const isToday = isCurrentMonth && d === todayDay
      const isChecked = checkedDates.includes(d)
      calendarDays.push({
        day: d,
        isEmpty: false,
        isToday,
        isChecked
      })
    }

    this.setData({ calendarDays })
  },

  // 切换月份
  prevMonth() {
    let { currentYear, currentMonth } = this.data
    currentMonth -= 1
    if (currentMonth < 1) {
      currentMonth = 12
      currentYear -= 1
    }
    this.setData({
      currentYear,
      currentMonth,
      checkedDates: []  // 清空旧数据，等待重新加载
    })
    this.loadCheckinData()
  },

  nextMonth() {
    let { currentYear, currentMonth } = this.data
    currentMonth += 1
    if (currentMonth > 12) {
      currentMonth = 1
      currentYear += 1
    }
    this.setData({
      currentYear,
      currentMonth,
      checkedDates: []
    })
    this.loadCheckinData()
  },

  // 加载复习数量
  async loadReviewCount() {
    try {
      const data = await reviewSession()
      if (data && data.wordQueue) {
        this.setData({ reviewCount: data.wordQueue.length })
      }
    } catch (err) {
      console.error('获取复习数量失败:', err)
    }
  },

  // 开始今日打卡
  startCheckin() {
    if (this.data.isCheckingIn) return
    
    this.setData({ isCheckingIn: true })
    
    wx.navigateTo({
      url: '/pages/learn/learn',
      complete: () => {
        this.setData({ isCheckingIn: false })
      }
    })
  },

  // 开始复习
  startReview() {
    if (this.data.reviewCount === 0) {
      wx.showToast({
        title: '暂无需要复习的单词',
        icon: 'none'
      })
      return
    }
    wx.navigateTo({
      url: '/pages/review/review'
    })
  },

  // 下拉刷新
  onPullDownRefresh() {
    this.loadCheckinData()
    this.loadReviewCount()
    wx.stopPullDownRefresh()
  }
})
