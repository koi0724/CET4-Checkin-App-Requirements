// 搜索页 - 本地词库搜索
const { getBeijingDate, getGreeting } = require('../../utils/util')

Page({
  data: {
    searchValue: '',
    filteredWords: [],
    totalResults: 0,
    searchLimitReached: false,
    isSearching: false,
    loading: true,
    showDrawer: false,
    drawerWord: null,
    // 顶部导航
    greeting: '',
    nickname: '',
    todayStr: ''
  },
  _allWords: [],
  _searchTimer: null,

  onLoad() {
    const app = getApp()
    const userInfo = app.globalData.userInfo || wx.getStorageSync('userInfo') || {}
    this.setData({
      greeting: getGreeting(),
      nickname: userInfo.nickname || '同学',
      todayStr: getBeijingDate()
    })
    this.loadWords()
  },

  loadWords() {
    this.setData({ loading: true })
    try {
      // 从本地加载词库
      const rawWords = require('../../utils/cet4-words.js')
      // 去重
      const seen = new Set()
      const wordList = rawWords.filter(w => {
        const key = (w.word || '').toLowerCase().trim()
        if (!key || seen.has(key)) return false
        seen.add(key)
        return true
      })
      this._allWords = wordList
      this.setData({ loading: false })
    } catch (err) {
      console.error('加载词库失败', err)
      this.setData({ loading: false })
      wx.showToast({ title: '加载词库失败', icon: 'none' })
    }
  },

  onSearchInput(e) {
    const value = e.detail.value
    this.setData({ searchValue: value })

    if (this._searchTimer) clearTimeout(this._searchTimer)
    this._searchTimer = setTimeout(() => {
      this._searchTimer = null
      this.doSearch(value)
    }, 300)
  },

  doSearch(keyword) {
    const searchStr = (keyword || '').trim().toLowerCase()
    if (!searchStr) {
      this.setData({
        filteredWords: [],
        isSearching: false
      })
      return
    }

    const filtered = this._allWords.filter(w => {
      const word = (w.word || '').toLowerCase()
      const chinese = (w.definition || '').toLowerCase()
      return word.includes(searchStr) || chinese.includes(searchStr)
    })

    // 前缀匹配的优先
    filtered.sort((a, b) => {
      const aStarts = (a.word || '').toLowerCase().startsWith(searchStr) ? 0 : 1
      const bStarts = (b.word || '').toLowerCase().startsWith(searchStr) ? 0 : 1
      if (aStarts !== bStarts) return aStarts - bStarts
      return (a.word || '').localeCompare(b.word || '')
    })

    // 限制显示条数，避免 setData 过大卡死
    const MAX_RESULTS = 200
    const sliced = filtered.slice(0, MAX_RESULTS)
    const total = filtered.length

    this.setData({
      filteredWords: sliced.map(w => ({
        word: w.word,
        partOfSpeech: w.partOfSpeech || '',
        definition: w.definition || '',
        phonetic: w.phonetic || ''
      })),
      totalResults: total,
      searchLimitReached: total > MAX_RESULTS,
      isSearching: true
    })
  },

  // 清除搜索
  onClearSearch() {
    if (this._searchTimer) clearTimeout(this._searchTimer)
    this._searchTimer = null
    this.setData({
      searchValue: '',
      filteredWords: [],
      totalResults: 0,
      searchLimitReached: false,
      isSearching: false
    })
  },

  // 点击单词打开详情抽屉
  onWordTap(e) {
    const word = e.currentTarget.dataset.word
    this.setData({
      drawerWord: word,
      showDrawer: true
    })
  },

  // 关闭详情抽屉
  onCloseDrawer() {
    this.setData({
      showDrawer: false,
      drawerWord: null
    })
  }
})
