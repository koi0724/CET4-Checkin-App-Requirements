// swiper-card 组件 - 带队列循环的滑动卡片
Component({
  options: {
    multipleSlots: true,
    styleIsolation: 'apply-shared'
  },

  properties: {
    words: {
      type: Array,
      value: [],
      observer: 'onWordsChange'
    },
    mode: {
      type: String,
      value: 'learn'
    }
  },

  data: {
    currentWord: null,
    wordQueue: [],
    recentIds: [],
    completedCount: 0,
    totalCount: 0,
    isFlipped: false,
    isCompleted: false,
    offsetX: 0,
    rotation: 0,
    isAnimating: false
  },

  attached() {
    this._swiping = false
    this.initCards()
  },

  methods: {
    onWordsChange() {
      this.initCards()
    },

    initCards() {
      const words = this.properties.words || []
      if (words.length === 0) {
        this.setData({
          currentWord: null,
          wordQueue: [],
          isCompleted: true,
          completedCount: 0,
          totalCount: 0
        })
        return
      }
      const shuffled = [...words]
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      const queue = shuffled.map(w => ({
        wordId: w.wordId || w.id || w._id,
        word: w.word,
        phonetic: w.phonetic || '',
        partOfSpeech: w.partOfSpeech || '',
        definition: w.definition || '',
        rememberCount: 0,
        isMastered: false
      }))
      this.setData({
        wordQueue: queue,
        totalCount: queue.length,
        completedCount: 0,
        recentIds: [],
        currentWord: queue[0],
        isCompleted: false,
        isFlipped: false,
        offsetX: 0,
        rotation: 0
      })
    },

    // 选下一个词（3词去重）
    pickNextWord() {
      const { wordQueue, recentIds } = this.data
      const available = wordQueue.filter(w => !w.isMastered)
      if (available.length === 0) return null

      let candidates = available.filter(w => !recentIds.includes(w.wordId))
      if (candidates.length === 0) {
        candidates = available
      }

      const picked = candidates[Math.floor(Math.random() * candidates.length)]

      const newRecent = [...recentIds, picked.wordId]
      if (newRecent.length > 3) newRecent.shift()
      this.data.recentIds = newRecent

      return picked
    },

    // 播放读音
    onPlaySound(accentType) {
      const word = this.data.currentWord?.word
      if (!word) return
      const type = accentType === 'uk' ? 1 : 2
      const audio = wx.createInnerAudioContext()
      audio.src = `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(word)}&type=${type}`
      audio.play()
    },

    // 点击翻面
    onCardTap() {
      if (this._swiping || this.data.isAnimating || this.data.isCompleted) return
      this.setData({ isFlipped: !this.data.isFlipped })
    },

    // 触摸开始
    onTouchStart(e) {
      if (this._swiping) this._swiping = false
      if (this.data.isAnimating || this.data.isCompleted) return
      this._touchTarget = e.target
      const touch = e.touches[0]
      this.startX = touch.clientX
      this.startY = touch.clientY
      this.startTime = Date.now()
      this.hasMoved = false
    },

    // 触摸移动
    onTouchMove(e) {
      if (this.data.isAnimating || this.data.isCompleted) return
      const touch = e.touches[0]
      const deltaX = touch.clientX - this.startX
      const deltaY = touch.clientY - this.startY
      if (Math.abs(deltaX) < Math.abs(deltaY) * 0.5) return

      this.hasMoved = true
      const maxOffset = 200
      const clampedOffset = Math.max(-maxOffset, Math.min(maxOffset, deltaX))
      const rotation = (clampedOffset / maxOffset) * 15

      this.setData({
        offsetX: clampedOffset,
        rotation: rotation
      })
    },

    // 触摸结束
    onTouchEnd() {
      if (this._swiping) this._swiping = false
      if (this.data.isAnimating || this.data.isCompleted) return

      // 点击读音按钮时播放读音，不触发翻转或滑动
      const accent = this._touchTarget?.dataset?.sound
      if (accent === 'uk' || accent === 'us') {
        this.onPlaySound(accent)
        this._touchTarget = null
        this.setData({ offsetX: 0, rotation: 0 })
        return
      }

      if (!this.hasMoved) {
        this.onCardTap()
        return
      }

      const deltaX = this.data.offsetX
      const deltaTime = Date.now() - this.startTime
      const velocity = Math.abs(deltaX) / (deltaTime || 1) * 1000

      if (Math.abs(deltaX) >= 100 || velocity >= 300) {
        const direction = deltaX > 0 ? 'right' : 'left'
        this.triggerSwipe(direction)
      } else {
        this.setData({ offsetX: 0, rotation: 0 })
      }
    },

    // 触发滑动
    triggerSwipe(direction) {
      this._swiping = true
      const fly = direction === 'right' ? 400 : -400
      this.setData({
        offsetX: fly,
        rotation: direction === 'right' ? 15 : -15,
        isFlipped: false
      })

      setTimeout(() => {
        this._swiping = false

        const queue = [...this.data.wordQueue]
        const currentWord = this.data.currentWord
        const wordInQueue = queue.find(w => w.wordId === currentWord.wordId)
        const isReview = this.properties.mode === 'review'

        if (wordInQueue) {
          if (isReview) {
            const idx = queue.findIndex(w => w.wordId === currentWord.wordId)
            if (idx !== -1) {
              const [moved] = queue.splice(idx, 1)
              queue.push(moved)
            }
            this.triggerEvent('swipe', {
              word: currentWord,
              direction: direction,
              isMastered: false,
              completedCount: this.data.completedCount,
              totalCount: this.data.totalCount
            })
            this.setData({
              wordQueue: queue,
              currentWord: queue[0],
              isFlipped: false,
              offsetX: 0,
              rotation: 0,
              isAnimating: false
            })
            return
          } else if (direction === 'left') {
            wordInQueue.rememberCount++
            if (wordInQueue.rememberCount >= 3) {
              wordInQueue.isMastered = true
              this.data.completedCount++
            }
            this.triggerEvent('swipe', {
              word: currentWord,
              direction: direction,
              isMastered: wordInQueue.isMastered,
              completedCount: this.data.completedCount,
              totalCount: this.data.totalCount
            })
          } else {
            wordInQueue.rememberCount = 0
            this.triggerEvent('swipe', {
              word: currentWord,
              direction: direction,
              isMastered: false,
              completedCount: this.data.completedCount,
              totalCount: this.data.totalCount
            })
          }
        }

        this.setData({ wordQueue: queue })

        const unmastered = queue.filter(w => !w.isMastered)
        if (unmastered.length === 0) {
          this.setData({
            isCompleted: true,
            currentWord: null,
            completedCount: this.data.completedCount,
            isAnimating: false
          })
          this.triggerEvent('cardsexhausted', {})
          return
        }

        const next = this.pickNextWord()
        this.setData({
          currentWord: next,
          completedCount: this.data.completedCount,
          isFlipped: false,
          offsetX: 0,
          rotation: 0,
          isAnimating: false
        })
      }, 350)
    }
  }
})
