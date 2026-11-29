const { appearanceData } = require('../../utils/appearance');
const { shareAppMessage, shareTimeline } = require('../../utils/share');
const { points } = require('../../utils/view');
const { withSession, hide, requireLogin, notify } = require('../../utils/page');
const { collectionOf } = require('../../utils/media-collections');
const { isFilm } = require('../../utils/resource-kinds');
const resourcePages = { materials:'/pages/materials/index', products:'/pages/products/index', films:'/pages/films/index' };

Page({
  onShareAppMessage: shareAppMessage,
  onShareTimeline: shareTimeline,
  data: Object.assign(appearanceData(), {
    materialCount: 0,
    filmCount: 0,
    version: require('../../utils/version'),
    balance: '0.00',
    dailyReward: '1,000',
    canCheckIn: false,
    openingResource: '',
  }),
  onShow() { withSession(this, this.render); },
  onHide() { hide(this); this.finishResourceOpen(); },
  onUnload() { this.onHide(); },
  render(state) {
    const credits = state.credits || {};
    this.setData({
      materialCount: state.media.filter(item => !item.character && collectionOf(item) === 'library').length,
      filmCount: state.artifacts.filter(isFilm).length,
      balance: points(credits.balance || 0),
      dailyReward: points(credits.dailyGrant === undefined ? 1000 : credits.dailyGrant).replace(/\.00$/, ''),
      canCheckIn: Boolean(credits.canCheckIn),
    });
  },
  credits() {
    if (requireLogin()) wx.navigateTo({ url: '/pages/credits/index' });
  },
  openResource(event) {
    const id = event.currentTarget.dataset.id, url = resourcePages[id];
    if (!url || this.data.openingResource) return;
    const operation = {};
    this._resourceOpen = operation;
    this.setData({openingResource:id});
    const fail = () => {
      if (this._resourceOpen !== operation) return;
      this.finishResourceOpen();
      notify(Error('页面暂时打不开，请重试。'));
    };
    this._openingResourceTimer = setTimeout(fail,15000);
    wx.navigateTo({url,fail});
  },
  finishResourceOpen() {
    this._resourceOpen = null;
    clearTimeout(this._openingResourceTimer);
    if (this.data.openingResource) this.setData({openingResource:''});
  },
});
