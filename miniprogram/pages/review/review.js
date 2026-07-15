// 复习页
const { reviewSession, reviewAction } = require('../../utils/api')

Page({
  data: {
    cardWords: [],
    loading: true,
    finished: false,
    // 统计
    rememberedCount: 0,
    forgottenCount: 0,
    totalWords: 0
  },

  onLoad() {
    this.loadReviewSession()
  },

  loadReviewSession() {
    this.setData({ loading: true })
    reviewSession().then(res => {
      const words = res.wordQueue || res.words || []
      this.setData({
        cardWords: words,
        loading: false,
        finished: false,
        rememberedCount: 0,
        forgottenCount: 0,
        totalWords: words.length
      })
    }).catch(err => {
      console.error('加载复习数据失败', err)
      this.setData({ loading: false, finished: true })
    })
  },

  // 滑动回调
  onSwipe(e) {
    const { direction, word } = e.detail
    const wordId = word ? word.wordId : ''

    if (direction === 'left') {
      // 左划 = 记住了
      this.setData({
        rememberedCount: this.data.rememberedCount + 1
      })
      if (wordId) {
        reviewAction(wordId, 'remember').catch(err => {
          console.error('复习-记住 同步失败', err)
        })
      }
    } else {
      // 右划 = 没记住
      this.setData({
        forgottenCount: this.data.forgottenCount + 1
      })
      if (wordId) {
        reviewAction(wordId, 'forget').catch(err => {
          console.error('复习-没记住 同步失败', err)
        })
      }
    }
  },

  goBack() {
    wx.navigateBack()
  }
})
