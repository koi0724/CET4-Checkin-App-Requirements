// 设置页 - 学习设置与个人信息编辑
const { userProfile } = require('../../utils/api')

Page({
  data: {
    // 学习设置
    dailyGoal: 10,
    goalOptions: [5, 10, 15, 20, 30, 50],
    showGoalPicker: false,

    // 个人信息
    avatarUrl: '',
    nickname: '',
    email: '',
    signature: '',

    // 校验状态
    emailError: '',
    signatureError: '',
    saving: false,

    // 版本
    version: '1.0.0'
  },

  onLoad() {
    const accountInfo = wx.getAccountInfoSync()
    this.setData({ version: accountInfo.miniProgram.version || '1.0.0' })
    this.loadSettings()
  },

  loadSettings() {
    userProfile.get().then(res => {
      const user = res || {}
      this.setData({
        dailyGoal: user.dailyGoal || 10,
        avatarUrl: user.avatarUrl || '',
        nickname: user.nickname || '',
        email: user.qqEmail || '',
        signature: user.signature || ''
      })
    }).catch(err => {
      console.error('加载设置失败', err)
    })
  },

  // ========== 学习设置 ==========

  // 显示每日任务量选择器
  onShowGoalPicker() {
    this.setData({ showGoalPicker: true })
  },

  // 选择任务量
  onSelectGoal(e) {
    const value = e.currentTarget.dataset.value
    this.setData({
      dailyGoal: value,
      showGoalPicker: false
    })
    userProfile.update({ dailyGoal: value }).catch(err => {
      console.error('保存学习目标失败', err)
    })
  },

  // 关闭选择器
  onCloseGoalPicker() {
    this.setData({ showGoalPicker: false })
  },

  // ========== 个人信息编辑 ==========

  // 修改头像
  onChangeAvatar() {
    wx.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const tempPath = res.tempFilePaths[0]
        this.setData({ avatarUrl: tempPath })
        wx.showToast({ title: '头像已更新，请保存', icon: 'none' })
      }
    })
  },

  // 昵称输入
  onNicknameInput(e) {
    this.setData({ nickname: e.detail.value })
  },

  // QQ邮箱输入
  onEmailInput(e) {
    const value = e.detail.value
    this.setData({ email: value })
    if (value && !/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(value)) {
      this.setData({ emailError: '邮箱格式不正确' })
    } else {
      this.setData({ emailError: '' })
    }
  },

  // 个性签名输入
  onSignatureInput(e) {
    const value = e.detail.value
    if (value.length > 30) {
      this.setData({ signature: value.slice(0, 30), signatureError: '最多30个字' })
    } else {
      this.setData({ signature: value, signatureError: '' })
    }
  },

  // 保存个人信息
  onSaveProfile() {
    if (this.data.email && !/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(this.data.email)) {
      wx.showToast({ title: '邮箱格式不正确', icon: 'none' })
      return
    }

    this.setData({ saving: true })

    const updateData = {
      nickname: this.data.nickname,
      qqEmail: this.data.email,
      signature: this.data.signature
    }

    if (this.data.avatarUrl && this.data.avatarUrl.startsWith('http')) {
      // 已有 URL 直接传
    } 
    else if (this.data.avatarUrl && this.data.avatarUrl.startsWith('wxfile')) {
      wx.cloud.uploadFile({
        cloudPath: `avatars/${Date.now()}.jpg`,
        filePath: this.data.avatarUrl,
        success: (uploadRes) => {
          updateData.avatarUrl = uploadRes.fileID
          this.saveProfile(updateData)
        },
        fail: () => {
          this.saveProfile(updateData)
        }
      })
      return
    }

    this.saveProfile(updateData)
  },

  saveProfile(data) {
    userProfile.update(data).then(() => {
      wx.showToast({ title: '保存成功', icon: 'success' })
      this.setData({ saving: false })
    }).catch(err => {
      wx.showToast({ title: '保存失败', icon: 'none' })
      this.setData({ saving: false })
    })
  },

  // ========== 导航 ==========

  goBack() {
    wx.navigateBack()
  }
})
