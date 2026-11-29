const { appearanceData } = require('../../utils/appearance');
const { shareAppMessage } = require('../../utils/share');
const { withSession, hide, requireLogin } = require('../../utils/page');
const { artifactView } = require('../../utils/view');
const { isProduct, isReviewPreview } = require('../../utils/resource-kinds');
const { loadThumbnails, coverError } = require('../../utils/thumbnails');

const kinds = [{id:'all',name:'全部'},{id:'sticker-pack',name:'表情'},{id:'image',name:'图片'},{id:'audio',name:'音频'},{id:'video',name:'视频样片'}];
const labels = {'sticker-pack':'表情套装',image:'图片',audio:'音频',video:'视频样片'};

Page({
  onShareAppMessage: shareAppMessage,
  data: { ...appearanceData(), kinds, kind:'all', query:'', items:[], count:0, pending:false, loadError:'' },
  onShow() {
    this._limit = 30;
    this._projects = [];
    this._projectKey = '';
    const loggedIn = withSession(this, this.render);
    if (!loggedIn) this.setData({pending:false,loadError:''});
  },
  onHide() { hide(this); this._projectRequest = null; },
  onUnload() { this.onHide(); },
  render(state) {
    const app = getApp();
    if (this._generation !== app._generation) {
      this._generation = app._generation;
      this._projects = []; this._projectKey = ''; this._projectRequest = null; this._limit = 30;
      this.setData({kind:'all',query:'',items:[],count:0,pending:false,loadError:''});
    }
    this.filterItems(state);
    if (!app.client.hasSession()) return;
    const key = (state.jobs || []).filter(job=>job.stickerGenerationTask).map(job=>job.id+':'+job.status).join('|') || 'initial';
    if (this._projectKey !== key) this.loadProjects(key);
  },
  async loadProjects(key) {
    const app = getApp(), generation = app._generation, request = {};
    this._projectRequest = request;
    this._projectKey = key;
    this.setData({pending:true,loadError:''});
    try {
      const response = await app.client.request('/api/sticker-projects');
      if (this._projectRequest !== request || !this._visible || generation !== app._generation) return;
      this._projects = response.projects || [];
      this.filterItems(app.state);
    } catch (error) {
      if (this._projectRequest === request && this._visible && generation === app._generation) this.setData({loadError:error.message || '暂时无法读取表情项目。'});
    } finally {
      if (this._projectRequest === request && this._visible && generation === app._generation) this.setData({pending:false});
    }
  },
  filterItems(state) {
    const client = getApp().client, projects = this._projects || [];
    const packs = new Set(projects.filter(project=>project.ready).map(project=>project.packId || 'custom-'+project.id));
    const files = (state?.artifacts || []).filter(item=>isProduct(item)&&!packs.has(item.sticker?.packId));
    const rows = files.map(item=>({
      ...artifactView(item, client), name:item.kind==='sticker-pack'?item.name.replace(/\.zip$/i,''):item.name,
      createdAt:item.createdAt, type:'artifact', label:labels[item.kind], icon:item.kind==='sticker-pack'?'create':isReviewPreview(item)?'films':item.kind==='audio'?'voice':'library',
    }));
    for (const project of projects) {
      const completed = project.completed || [], candidates = project.styleCandidates || [];
      if (!completed.length && !candidates.length) continue;
      rows.push({id:project.id,type:project.ready?'pack':'sticker',kind:'sticker-pack',name:project.recipe.name,
        label:project.ready?'表情套装':completed.length?'动作样张':'候选画风',icon:'create',createdAt:project.createdAt,
        duration:completed.length?completed.length+' 个动作':candidates.length+' 款画风',
        coverSource:completed[0]?.thumbnailUrl || candidates[0]?.previewUrl, cover:'',
        packId:project.packId || 'custom-'+project.id, sessionId:project.sessionId});
    }
    const query = this.data.query.trim().toLowerCase(), kind = this.data.kind;
    const matches = rows.filter(row=>(kind==='all'||row.kind===kind)&&(row.name+' '+row.label).toLowerCase().includes(query))
      .sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
    this.setData({items:matches.slice(0,this._limit),count:matches.length});
    loadThumbnails(this,'items',client);
  },
  search(event) { this.setData({query:event.detail.value}); this._limit=30; this.filterItems(getApp().state); },
  selectKind(event) { this.setData({kind:event.currentTarget.dataset.id}); this._limit=30; this.filterItems(getApp().state); },
  more() { this._limit+=30; this.filterItems(getApp().state); },
  retry() { this.loadProjects(this._projectKey); },
  coverError(event) { coverError(this,'items',event,getApp().client); },
  login() { requireLogin(); },
  open(event) {
    const row = this.data.items.find(item=>item.id===event.currentTarget.dataset.id);
    if (!row || !requireLogin()) return;
    const id = encodeURIComponent(row.id), session = encodeURIComponent(row.sessionId||'');
    const url = row.type==='pack' ? '/pages/stickers/index?packId='+encodeURIComponent(row.packId)+'&sessionId='+session
      : row.type==='sticker' ? '/pages/sticker-studio/index?projectId='+id+'&sessionId='+session
      : '/pages/player/index?type=artifact&id='+id;
    wx.navigateTo({url});
  },
});
