const { appearanceData } = require('../../utils/appearance');
const { shareAppMessage } = require("../../utils/share");
Page({
  onShareAppMessage: shareAppMessage,
  data: Object.assign(appearanceData(), { busy: false, consentAccepted: false, error: '' }),
  onLoad(query){this._stickerMode=['static','dynamic'].includes(query.stickerMode)?query.stickerMode:null;this._stickerStyle=['soft','round','lightmao','custom'].includes(query.stickerStyle)?query.stickerStyle:null;},
  goAfterLogin(){if(this._stickerMode)wx.redirectTo({url:'/pages/sticker-studio/index?mode='+this._stickerMode+'&from=template'+(this._stickerStyle?'&styleId='+this._stickerStyle:'')});else wx.switchTab({url:'/pages/chat/index'});},
  async onShow() {
    if (getApp().applyAppearance) getApp().applyAppearance(this);
    const app = getApp(); app._redirecting = false;
    if (app.client.hasSession()) {
      try {
        const result = await app.client.request('/api/auth/me');
        if (!result.user || result.user.authProvider !== 'wechat') { app.reset(); return; }
        app.user = result.user; await app.refresh(); this.goAfterLogin();
      }
      catch (error) { if (error.status === 401) app.reset(); else this.setData({ error: error.message }); }
    }
  },
  changeConsent(event) {
    if (this.data.busy) return;
    this.setData({ consentAccepted: event.detail.value.includes('agreements'), error: '' });
  },
  async submit() {
    if (this.data.busy) return;
    if (!this.data.consentAccepted) {
      this.setData({ error: '请先阅读并勾选同意《用户服务协议》和《隐私政策》。' });
      return;
    }
    this.setData({ busy: true, error: '' });
    try {
      const app = getApp(), result = await app.client.wechatLogin();
      app.user = result.user; await app.refresh(); this.goAfterLogin();
    } catch (error) { this.setData({ error: error.message }); }
    finally { this.setData({ busy: false }); }
  },
  browse() { wx.switchTab({ url: '/pages/chat/index' }); },
  legal(event) { wx.navigateTo({ url: '/pages/legal/index?type=' + event.currentTarget.dataset.type }); },
});
