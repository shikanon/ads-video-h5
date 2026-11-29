import test from 'node:test';
import assert from 'node:assert/strict';
import { capturePage, miniRequire, recorderFixture } from './fixtures/nativeClient';

const event = (dataset: Record<string, string>) => ({ currentTarget: { dataset } });
const template = (id = 'video-style-interface') => ({ id, name: '界面动效', description: '产品演示', skillName: id, defaults: { seconds: 12 } });
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

function fixture() {
  const calls: any[] = [];
  const state: any = { activeSessionId: 'one', sessions: [{ id: 'one', messages: [] }], media: [], artifacts: [], jobs: [], templates: [template()], models: [], settings: {} };
  const app: any = { _generation: 1, state, client: { hasSession: () => true, previewUrl: () => '', templateAssetUrl: () => '', request: async () => ({ templates: state.templates }) }, subscribe: () => () => {}, refresh: async () => state };
  const wx: any = { switchTab: (options: any) => calls.push(options), navigateTo: (options: any) => calls.push(options), showToast: (options: any) => calls.push(options), pageScrollTo() {}, showShareMenu() {}, getRecorderManager: recorderFixture };
  return { app, wx, state, calls };
}

test('the navigation map covers registered pages and turns a verified suggestion into a user-triggered visit',async t=>{
  const guide=miniRequire('./miniprogram/utils/app-guide');
  const registration=miniRequire('./miniprogram/app.json');
  const registered=new Set<string>(registration.pages);
  const covered=new Set<string>(guide.flatMap((item:any)=>item.page?[item.page]:item.route?[item.route.slice(1).split('?')[0]]:[]));
  assert.deepEqual([...registered].filter(page=>!covered.has(page)),[]);
  assert.equal(new Set(guide.map((item:any)=>item.id)).size,guide.length);
  for(const entry of guide.filter((item:any)=>item.route)) assert.ok(registered.has(entry.route.slice(1).split('?')[0]));
  const f=fixture(),chat=await capturePage('chat',f.app,f.wx);chat.onLoad();chat.onShow();
  t.after(()=>chat.onUnload());
  f.state.sessions[0].messages=[
    {id:'question',role:'user',text:'制作归档在哪？'},
    {id:'reply',role:'assistant',text:'到素材页打开制作归档。需要直达吗？',navigationId:'production'},
    {id:'bad',role:'assistant',text:'错误入口',navigationId:'/pages/unknown/index'},
  ];
  chat.render(f.state);
  assert.equal(chat.data.messages[2].navigation,undefined);
  assert.equal(f.calls.filter(row=>row.url).length,0);
  chat.guideNavigationTap(event({id:'/pages/unknown/index'}));
  assert.equal(f.calls.filter(row=>row.url).length,0);
  chat.guideNavigationTap(event({id:'production'}));
  assert.equal(f.calls.filter(row=>row.url).at(-1)?.url,'/pages/materials/index?collection=production');
  const materials=await capturePage('materials',f.app,f.wx);
  materials.onLoad({collection:'production'});
  assert.equal(materials.data.collection,'production');
});

test('tools template selection fills its own editable draft without sending or changing the chat',async()=>{
  const f=fixture(),chat=await capturePage('chat',f.app,f.wx);chat.onLoad();chat.onShow();chat.setData({prompt:'原对话草稿'});chat.onHide();
  const gallery=await capturePage('templates',f.app,f.wx);gallery.onLoad();gallery.onShow();await tick();await gallery.category(event({id:'video'}));
  gallery.chooseTemplate(event({id:template().id}));assert.match(gallery.data.prompt,/@界面动效/);assert.equal(f.state.jobs.length,0);assert.equal(f.app.pendingTemplate,undefined);assert.equal(f.calls.filter(c=>c.url==='/pages/chat/index').length,0);
  gallery.onHide();chat.onShow();assert.equal(chat.data.prompt,'原对话草稿');chat.onUnload();
});

test('a selection from the template tab waits for initial state and never applies to a different account or conversation', async () => {
  const f = fixture(), chat = await capturePage('chat', f.app, f.wx);
  chat.onLoad(); f.app.state = null;
  f.app.pendingTemplate = { id: template().id, generation: 1 };
  chat.onShow();
  assert.ok(f.app.pendingTemplate, 'state has not arrived yet');
  f.app.state = f.state; chat.render(f.state);
  assert.equal(chat.data.templateName, '界面动效');
  chat.setData({ prompt: '原草稿', templateName: '' });
  f.app.pendingTemplate = { id: template().id, generation: 1, sessionId: 'other' };
  chat.render(f.state); assert.equal(chat.data.prompt, '原草稿');
  assert.match(f.calls.at(-1).title, /会话已切换/);
  f.app.pendingTemplate = { id: template().id, generation: 0, sessionId: 'one' };
  chat.render(f.state); assert.equal(chat.data.prompt, '原草稿');
  chat.onUnload();
});

test('tool catalog preserves a usable selection on fetch failure and ignores stale account responses',{timeout:5000},async()=>{
 const f=fixture(),gallery=await capturePage('templates',f.app,f.wx);gallery.onLoad();gallery.onShow();await tick();await gallery.category(event({id:'video'}));const count=gallery.data.cards.length;
 f.app.client.request=async()=>{throw Error('离线');};await gallery.load();assert.equal(gallery.data.cards.length,count);assert.equal(gallery.data.error,'离线');
 let finish:any;f.app.client.request=route=>route.includes('/config')?Promise.resolve({}):route.endsWith('/sticker-packs')?Promise.resolve({packs:[]}):new Promise(r=>{finish=r;});const pending=gallery.load();f.app._generation++;f.app.client.hasSession=()=>false;gallery.onHide();gallery.onShow();finish({templates:[template('old-account')]});await pending;assert.equal(gallery.data.cards.some(c=>c.id==='old-account'),false);assert.ok(gallery.data.cards.length>0);assert.equal(gallery.data.guest,true);gallery.onHide();
});

test('materials and films have separate filters, pagination and player routes', async () => {
  const f = fixture();
  const base = { kind: 'video', createdAt: '2026-11-14T00:00:00Z', url: '' };
  f.state.media = Array.from({ length: 35 }, (_, i) => ({ ...base, id: 'm' + i, name: '原片' + i }));
  f.state.artifacts = Array.from({ length: 35 }, (_, i) => ({ ...base, id: 'a' + i, name: '成片' + i }));
  f.state.jobs = [{ id: 'job', sessionId: 'one', status: 'running', progress: 30 }];
  const materials = await capturePage('materials', f.app, f.wx);
  materials.onLoad(); materials.onShow();
  materials.filter(event({ kind: 'video' })); materials.search({ detail: { value: '原片' } }); materials.more();
  assert.equal(materials.data.items.length, 35);
  materials.onHide();
  const films = await capturePage('films', f.app, f.wx);
  films.onLoad(); films.onShow();
  assert.equal(films.data.items.length, 30); assert.equal(films.data.query, ''); assert.equal(films.data.filter, 'all');
  assert.equal(films.data.jobs[0].id, 'job');
  films.play(event({ id: 'a1' })); assert.match(f.calls.at(-1).url, /type=artifact&id=a1$/);
  films.search({ detail: { value: '成片1' } }); assert.equal(films.data.count, 11);
  films.onHide(); materials.onShow();
  assert.equal(materials.data.items.length, 35); assert.equal(materials.data.query, '原片'); assert.equal(materials.data.filter, 'video');
  assert.equal(materials.data.jobs.length, 0);
  materials.play(event({ id: 'm1' })); assert.match(f.calls.at(-1).url, /type=media&id=m1$/);
  materials.onHide(); films.onShow(); assert.equal(films.data.query, '成片1'); films.onUnload();
});

test('film analysis opens materials directly or starts in the clips archive', async () => {
  const f = fixture(), analysis = await capturePage('film', f.app, f.wx);
  analysis.library(); analysis.clips();
  assert.deepEqual(f.calls.map(call => call.url), ['/pages/materials/index', '/pages/materials/index?collection=clips']);
  const page = await capturePage('materials', f.app, f.wx);
  page.onLoad({ collection: 'clips' }); page.onShow();
  assert.equal(page.data.section, 'materials'); assert.equal(page.data.collection, 'clips');
  page.onUnload();
});

test('late material thumbnail downloads cannot update hidden materials or the film page', async () => {
  const f = fixture(); let finish: any;
  f.state.media = [{ id: 'same', kind: 'image', name: '素材', url: '/private/material' }];
  f.state.artifacts = [{ id: 'same', kind: 'video', name: '成片', createdAt: '2026-11-14', coverUrl: '/private/film' }];
  f.app.client.download = (source: string) => source === '/private/material' ? new Promise(resolve => { finish = resolve; }) : Promise.resolve('film-cover');
  const materials = await capturePage('materials', f.app, f.wx); materials.onLoad(); materials.onShow(); materials.onHide();
  const films = await capturePage('films', f.app, f.wx); films.onLoad(); films.onShow(); await tick();
  finish('material-cover'); await tick();
  assert.notEqual(materials.data.items[0].cover, 'material-cover');
  assert.equal(films.data.items[0].cover, 'film-cover');
  assert.equal(films.data.items[0].coverSource, '/private/film'); films.onUnload();
});

test('news and editing starters fill a local tool prompt without starting a paid task',async()=>{
 const f=fixture(),gallery=await capturePage('templates',f.app,f.wx);gallery.onLoad();gallery.onShow();await tick();await gallery.category(event({id:'video'}));
 gallery.chooseTemplate(event({id:'qingjian-hot-video'}));assert.match(gallery.data.prompt,/新闻/);assert.equal(f.state.jobs.length,0);assert.equal(f.app.pendingTemplate,undefined);gallery.onHide();
});

test('products include saved sticker projects and review files but exclude render nodes and final films',async()=>{
  const f=fixture(),createdAt='2026-11-29';
  f.state.artifacts=[
    {id:'pack-zip',kind:'sticker-pack',name:'角色表情包.zip',createdAt,sticker:{packId:'custom-pack'}},
    {id:'preview',kind:'video',name:'音乐样片',reviewPreview:true,createdAt},
    {id:'node',kind:'video',name:'作品 · 节点1（无声）',createdAt},
    {id:'film',kind:'video',name:'最终成片',createdAt},
  ];
  f.app.client.request=async(route:string)=>{
    assert.equal(route,'/api/sticker-projects');
    return {projects:[
      {id:'pack',packId:'custom-pack',ready:true,recipe:{name:'角色表情包'},completed:[{}],createdAt,sessionId:'one'},
      {id:'sample',recipe:{name:'动作测试'},completed:[{}],createdAt},
    ]};
  };
  const page=await capturePage('products',f.app,f.wx);
  page.onShow();await tick();
  assert.deepEqual(Array.from(page.data.items,(row:any)=>row.id),['preview','pack','sample']);
  page.selectKind(event({id:'sticker-pack'}));
  page.search({detail:{value:'动作'}});
  assert.deepEqual(Array.from(page.data.items,(row:any)=>row.id),['sample']);
  page.open(event({id:'sample'}));
  assert.match(f.calls.at(-1).url,/sticker-studio\/index\?projectId=sample/);
  page.onHide();
});

test('resource menu keeps operations available and drops a choice after leaving the page', async () => {
  const f = fixture(); f.state.media = [{ id: 'm', kind: 'video', name: '片段', createdAt: '2026-11-15', url: '' }];
  let sheet: any; f.wx.showActionSheet = (options: any) => { sheet = options; };
  const page = await capturePage('materials', f.app, f.wx); page.onLoad(); page.onShow();
  assert.equal(page.data.kindCounts.video, 1);
  const pending = page.itemMenu(event({ id: 'm' })); assert.deepEqual(Array.from(sheet.itemList), ['预览', '重命名', '用来创作', '拉片分析', '删除素材', '素材整理 / MV设置']);assert.ok(sheet.itemList.length<=6);
  page.onHide(); sheet.success({ tapIndex: 2 }); await pending; assert.equal(f.app.pendingAttachments, undefined);
  page.onShow(); const choice = page.itemMenu(event({ id: 'm' })); sheet.success({ tapIndex: 2 }); await choice;
  assert.deepEqual(Array.from(f.app.pendingAttachments), ['m']);
  const folders=page.itemMenu(event({id:'m'}));sheet.success({tapIndex:5});await tick();assert.ok(sheet.itemList.includes('移入文件夹'));sheet.success({tapIndex:0});await folders;assert.equal(page.data.pickingFolder,true);assert.deepEqual(Array.from(page.data.selectedIds),['m']);page.onHide();
});

test('holding a resource selects it, confirms the batch once, and leaves a blocked item selected for retry', async () => {
  const f = fixture();
  f.state.media = ['one', 'busy', 'three'].map(id => ({ id, name: id, kind: 'image', url: '' }));
  let confirm: any, dialogs = 0;
  f.wx.showModal = (options: any) => { confirm = options; dialogs++; };
  const routes: string[] = [];
  f.app.mutate = async (route: string, _body: unknown, method: string) => {
    assert.equal(method, 'DELETE');
    routes.push(route);
    if (route.endsWith('/busy')) throw Object.assign(new Error('素材正在任务中使用。'), { status: 409 });
    f.state.media = f.state.media.filter((item: any) => !route.endsWith('/' + item.id));
    page.render(f.state);
  };
  const page = await capturePage('materials', f.app, f.wx);
  page.onLoad();
  page.onShow();
  page.selectOnHold(event({ id: 'one' }));
  page.play(event({ id: 'busy' }));
  page.play(event({ id: 'three' }));
  assert.deepEqual(Array.from(page.data.selectedIds), ['one', 'busy', 'three']);
  assert.equal(f.calls.some(call => call.url), false);

  const cancelled = page.removeSelected();
  confirm.success({ confirm: false });
  await cancelled;
  assert.equal(routes.length, 0);
  assert.equal(page.data.selectedIds.length, 3);

  const deleting = page.removeSelected();
  await page.removeSelected();
  assert.equal(dialogs, 2);
  confirm.success({ confirm: true });
  await deleting;
  assert.deepEqual(routes, ['/api/media/one', '/api/media/busy', '/api/media/three']);
  assert.deepEqual(Array.from(page.data.selectedIds), ['busy']);
  assert.equal(page.data.items[0].selected, true);
  assert.match(page.data.deleteError, /1 项未删除.*正在任务中/);
  page.onHide();
});

test('works use their own selection and delete endpoint, and changing accounts stops the remaining requests', async () => {
  const f = fixture();
  f.state.media = [{ id: 'same', name: '素材', kind: 'image', url: '' }];
  f.state.artifacts = ['same', 'other'].map(id => ({ id, name: id, kind: 'video', url: '', createdAt: '2026-11-22' }));
  f.wx.showModal = (options: any) => options.success({ confirm: true });
  const routes: string[] = [];
  f.app.mutate = async (route: string) => { routes.push(route); f.app._generation++; };
  const materials = await capturePage('materials', f.app, f.wx);
  materials.onLoad(); materials.onShow();
  materials.selectOnHold(event({ id: 'same' })); materials.onHide();
  const page = await capturePage('films', f.app, f.wx);
  page.onLoad();
  page.onShow();
  assert.equal(page.data.selectedIds.length, 0);
  page.selectOnHold(event({ id: 'same' }));
  page.play(event({ id: 'other' }));
  await page.removeSelected();
  assert.deepEqual(routes, ['/api/artifacts/same']);
  page.onShow();
  assert.equal(page.data.selecting, false);
  assert.equal(page.data.deleting, false);
  page.onHide();
});
