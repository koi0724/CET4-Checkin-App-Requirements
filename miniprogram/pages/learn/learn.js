// pages/learn/learn.js
// CET-4 单词打卡 - 学习页
const { learnSession, learnAction } = require('../../utils/api')

Page({
  data: {
    wordList: [],
    currentWord: null,
    // 进度
    totalWords: 0,
    learnedWords: 0,
    progressPercent: 0,
    // 今日目标
    dailyGoal: 15,
    // 统计
    totalRemembered: 0,
    totalForgotten: 0,
    // 状态
    isLoading: true,
    isCompleted: false,
    // 卡片组件传入的单词
    cardWords: []
  },

  onLoad() {
    this.loadSession()
  },

  // 加载学习会话
  async loadSession() {
    this.setData({ isLoading: true })

    try {
      wx.showLoading({ title: '加载中...', mask: true })

      const data = await learnSession()

      if (data) {
        const words = data.wordQueue || data.words || []
        console.log('[learn] 会话数据:', '单词数:', words.length, '会话ID:', data._id)

        // 去重增强：过滤掉完全相同的单词
        const uniqueWords = this.deduplicateWords(words)

        this.setData({
          wordList: uniqueWords,
          totalWords: uniqueWords.length,
          dailyGoal: data.dailyGoal || 15,
          isLoading: false,
          cardWords: uniqueWords,
          isCompleted: uniqueWords.length === 0
        })
      } else {
        this.setData({
          isLoading: false,
          isCompleted: true,
          wordList: [],
          cardWords: []
        })
      }

      wx.hideLoading()
    } catch (err) {
      wx.hideLoading()
      console.error('加载学习会话失败:', err)
      this.setData({
        isLoading: false,
        isCompleted: true
      })
      wx.showToast({
        title: err.message || '加载失败',
        icon: 'none'
      })
    }
  },

  // 单词去重
  deduplicateWords(words) {
    if (!words || words.length === 0) return []
    const seen = new Set()
    return words.filter(w => {
      const id = w.wordId || w.id || w._id
      if (seen.has(id)) return false
      seen.add(id)
      return true
    })
  },

  // 滑动卡片事件处理 - 滑动结束
  onCardSwipe(e) {
    const { word, direction, isMastered, completedCount, totalCount } = e.detail
    if (!word) return

    const wordId = word.wordId || word.id || word._id || ''

    if (direction === 'left') {
      // 左划 = 记住了
      this.setData({
        totalRemembered: this.data.totalRemembered + 1
      })

      // 同步到云端
      if (wordId) {
        learnAction(wordId, 'remember').catch(err => {
          console.error('学习-记住 同步失败', err)
        })
      }

      // 使用组件传来的完成数更新进度
      if (completedCount !== undefined) {
        const progress = totalCount > 0 ? Math.min(100, (completedCount / totalCount) * 100) : 0
        this.setData({
          learnedWords: completedCount,
          totalWords: totalCount,
          progressPercent: progress
        })
      }
    } else if (direction === 'right') {
      // 右划 = 没记住
      this.setData({
        totalForgotten: this.data.totalForgotten + 1
      })

      // 同步到云端
      if (wordId) {
        learnAction(wordId, 'forget').catch(err => {
          console.error('学习-没记住 同步失败', err)
        })
      }

      // 使用组件传来的完成数更新进度
      if (completedCount !== undefined) {
        const progress = totalCount > 0 ? Math.min(100, (completedCount / totalCount) * 100) : 0
        this.setData({
          learnedWords: completedCount,
          totalWords: totalCount,
          progressPercent: progress
        })
      }
    }
  },

  goBack() {
    wx.navigateBack({
      delta: 1
    })
  }
})
