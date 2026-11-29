import test from 'node:test';
import assert from 'node:assert/strict';
import { capturePage, recorderFixture, miniRequire } from './fixtures/nativeClient';
import { mvTemplateSelection, type MvTemplateInput } from '../server/mvTemplate';

const event = (dataset: Record<string, string>) => ({ currentTarget: { dataset } });

async function fixture(mode = 'work') {
  const calls: any[] = [];
  const state: any = {
    activeSessionId: 'work', sessions: [{ id: 'work', mode, messages: [] }],
    media: [], artifacts: [], jobs: [], templates: [{ id: 'animated-science-video', name: '动态图解', output: 'video' }],
  };
  const app: any = {
    _generation: 1, state, subscribe: () => () => {}, refresh: async () => state,
    commit(next: any) { app.state = next; },
    client: { hasSession: () => true, previewUrl: () => '' },
    async mutate(route: string, request: any) { calls.push({ route, request }); return state; },
  };
  const platform = {
    getRecorderManager: recorderFixture, showToast() {}, hideKeyboard() {},
    showModal(options: any) { options.success({ confirm: true }); },
  };
  const page = await capturePage('chat', app, platform);
  page.onLoad();
  page.onShow();
  return { app, state, page, calls, platform };
}

async function say(page:any, prompt:string) {
  page.setData({prompt});
  await page.send();
}

test('the chat hint fills an editable draft and starts a guided template before creating anything', async () => {
  const { page, calls } = await fixture('chat');
  const previous = page.data.workHint.id;
  page.rotateWorkHint();
  assert.notEqual(page.data.workHint.id, previous);
  const entry = miniRequire('./miniprogram/pages/chat/work-entry');
  page.setData({ workHint: entry.suggestions.find((item: any) => item.id === 'explain'), prompt: '保留草稿' });
  page.acceptWorkHint();
  assert.equal(page.data.prompt, '保留草稿');
  assert.equal(calls.length, 0);
  page.setData({ prompt: '' });
  page.acceptWorkHint();
  assert.equal(page.data.prompt, '用 45 秒讲明白什么是大模型');
  assert.equal(page.data.focus, false);
  assert.equal(calls.length, 0);
  await page.send();
  assert.equal(calls.length,0);
  assert.equal(page.data.guideStep.id,'topic');
  await say(page,'确认');
  assert.equal(page.data.guideStep.id,'requirements');
  await say(page,'跳过');
  assert.equal(calls.length,0);
  await say(page,'确认制作');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].route, '/api/chat');
  assert.equal(calls[0].request.interaction, 'create');
  assert.match(calls[0].request.message, /^@animated-science-video /);
  assert.equal(page.data.prompt, '');
  page.onUnload();
});

test('quick suggestions rotate one of three unique entries and still fill the draft when tapped', async () => {
  const { page, calls } = await fixture('chat');
  const ids = () => Array.from(page.data.visibleSuggestions, (item: any) => item.id);
  let before = ids();
  assert.equal(new Set(before).size, 3);
  for (let i = 0; i < 10; i++) {
    page.rotateSuggestions();
    const next = ids();
    assert.equal(new Set(next).size, 3);
    assert.equal(next.filter((id, index) => id !== before[index]).length, 1);
    assert.equal(next.filter(id => !before.includes(id)).length, 1);
    before = next;
  }
  page.setData({ keyboardHeight: 240 });
  page.rotateSuggestions();
  assert.deepEqual(ids(), before);
  page.setData({ keyboardHeight: 0 });
  await page.selectWorkStarter(event({ id: before[0] as string }));
  assert.ok(page.data.prompt);
  assert.equal(calls.length, 0);
  page.onHide();
  assert.equal(page._suggestionTimer, null);
  page.rotateSuggestions();
  assert.deepEqual(ids(), before);
  page.onUnload();
});

test('work mode has no inline hint but its sidebar can open the skill picker', async () => {
  const { page, calls } = await fixture();
  page.acceptWorkHint();
  await page.showWorkTemplates();
  assert.equal(page.data.prompt, '');
  assert.equal(page.data.workCatalogOpen, true);
  assert.equal(page.data.mode, 'work');
  page.closeWorkTemplates();
  page.setData({ mode: 'chat' });
  page.editInsteadOfHint();
  assert.equal(page.data.focus, true);
  assert.equal(page.data.prompt, '');
  assert.equal(calls.length, 0);
  page.onUnload();
});

test('a skill chosen from work fills the chat draft and keeps the work draft', async () => {
  const { app, state, page, calls } = await fixture();
  state.features = { conversationModes: true };
  state.sessions.push({ id: 'chat', mode: 'chat', messages: [] });
  page._drafts.chat = { prompt: '对话主题', cursor: 4, attachmentIds: [] };
  page.setData({ prompt: '保留我的工作草稿', cursor: 8, sidebarOpen: true });
  await page.showWorkTemplates();
  assert.equal(page.data.sessionId, 'work');
  assert.equal(calls.length, 0);
  await page.selectWorkStarter(event({ id: 'science' }));
  assert.equal(page.data.mode, 'chat');
  assert.equal(page.data.sessionId, 'chat');
  assert.equal(page.data.prompt, '@知识科普动态图视频 对话主题');
  assert.equal(page._drafts.work.prompt, '保留我的工作草稿');
  assert.equal(page.data.workCatalogOpen, false);
  assert.deepEqual(calls.map(call => call.route), ['/api/sessions/chat/activate']);
  assert.equal(app.state.sessions.find((session: any) => session.id === 'work').mode, 'work');
  page.onUnload();
});

test('choosing a skill without a chat draft creates a separate chat and preserves the empty work session', async () => {
  const { app, state, page } = await fixture();
  state.features = { conversationModes: true };
  let creations = 0;
  app.mutate = async (route: string, request: any) => {
    assert.equal(route, '/api/sessions');
    assert.equal(request.mode, 'chat');
    assert.equal(request.reuseEmpty, false);
    creations++;
    return { ...state, activeSessionId: 'new-chat', sessions: [...state.sessions, { id: 'new-chat', mode: 'chat', messages: [] }] };
  };
  await page.showWorkTemplates();
  assert.equal(creations, 0);
  await page.selectWorkStarter(event({ id: 'science' }));
  assert.equal(creations, 1);
  assert.equal(page.data.sessionId, 'new-chat');
  assert.equal(page.data.prompt, '@知识科普动态图视频 ');
  assert.equal(app.state.sessions.find((session: any) => session.id === 'work').mode, 'work');
  page.onUnload();
});

test('the skill picker offers bundled skills before state sync and folds in the published catalog once', async () => {
  const { app, page, calls } = await fixture('chat');
  app.state = null;
  app.client.hasSession = () => false;
  let requests = 0, respond!: (value: unknown) => void;
  app.client.request = (route: string) => {
    assert.equal(route, '/api/templates');
    requests++;
    return new Promise(resolve => { respond = resolve; });
  };
  page.setData({ sidebarOpen: true, prompt: '保留的主题' });
  const loading = page.showWorkTemplates();
  assert.equal(page.data.sidebarOpen, false);
  const names = () => Array.from(page.data.workCatalog, (item: any) => item.name);
  assert.ok(names().includes('界面动效'));
  assert.ok(names().includes('热点新闻'));
  assert.ok(names().includes('新角色静态表情'));
  assert.ok(names().length > 3);
  await page.showWorkTemplates();
  assert.equal(requests, 1);
  respond({ templates: [
    { id: 'defold-game', name: 'Defold游戏' },
    { id: 'defold-game', name: 'Defold游戏' },
    { id: 'animated-science-video', name: '动态图科普视频' },
  ] });
  await loading;
  assert.equal(names().filter(name => name === 'Defold游戏').length, 1);
  assert.equal(names().includes('动态图科普视频'), false);
  page.selectWorkStarter(event({ id: 'qingjian-hot-video' }));
  assert.equal(page.data.prompt, '@热点新闻 保留的主题');
  page.selectWorkStarter(event({ id: 'defold-game' }));
  assert.equal(page.data.prompt, '@defold-game 保留的主题');
  assert.equal(page.data.templateName, 'Defold游戏');
  assert.equal(page.data.workCatalogOpen, false);
  assert.equal(calls.length, 0);
  page.onUnload();
});

test('the skill picker keeps bundled entries and can retry if its catalog request fails', async () => {
  const { app, page } = await fixture('chat');
  app.state.templates = [];
  let requests = 0;
  app.client.request = async () => {
    if (++requests === 1) throw Error('离线');
    return { templates: [{ id: 'video-style-pixel', name: '像素游戏' }] };
  };
  await page.showWorkTemplates();
  assert.ok(page.data.workCatalog.some((item: any) => item.id === 'video-style-interface'));
  page.closeWorkTemplates();
  await page.showWorkTemplates();
  assert.equal(requests, 2);
  assert.ok(page.data.workCatalog.some((item: any) => item.id === 'video-style-pixel'));
  page.onUnload();
});

test('sticker initiation stays in the conversation and retries an uncertain submission with the same ID', async () => {
  const { app, state, page, calls } = await fixture();
  state.media = [{ id: 'reference', name: '参考图', kind: 'image' }];
  page.setData({ attachmentIds: ['reference'] });
  page.selectWorkStarter(event({ id: 'sticker' }));
  await page.send();
  assert.equal(page.data.workGuide.type, 'sticker');
  assert.equal(calls.length, 0);
  await say(page,'参考图');
  await say(page,'默认');
  await say(page,'确认');
  await say(page,'跳过');
  assert.equal(calls.length,0);
  app.client.request = async (route: string, body: any) => {
    if (route.endsWith('/config')) return { available: true, pricing: { styleCandidates: 6, pricingHash: 'price' } };
    calls.push({ route, body });
    if (calls.length === 1) throw Error('响应丢失');
    return { state };
  };
  await say(page,'确认制作');
  assert.equal(page.data.guideWarning, '响应丢失');
  await say(page,'确认制作');
  assert.equal(calls[1].body.requestId, calls[0].body.requestId);
  assert.equal(calls[1].body.sessionId, 'work');
  assert.equal(calls[1].body.recipe.referenceMediaId, 'reference');
  assert.equal(calls[1].body.recipe.mode, 'dynamic');
  assert.equal(page.data.workPanel, null);
  assert.equal(page.data.workGuide, null);
  page.onUnload();
});

test('chat MV confirms each field, allows opt-in navigation and starts with the required server placement', async t => {
  const { app, state, page, platform } = await fixture('chat');
  t.after(() => page.onUnload());
  state.mediaFolders = [{ id: 'folder', name: '画中归人', ownerId: 'owner' }];
  state.media = [
    { id: 'shot', kind: 'image', folderId: 'folder', ownerId: 'owner' },
    { id: 'sound', name: '自选音源.mp4', kind: 'video', hasAudio: true, duration: 30, ownerId: 'owner' },
  ];
  const navigation:string[] = [];
  Object.assign(platform,{navigateTo:({url}:any)=>navigation.push(url)});
  await say(page,'@音乐MV');
  assert.equal(page.data.workPanel,null);
  assert.equal(page.data.guideStep.id,'folder');
  assert.match(page.data.guideDetail,/＋ 文件夹/);
  assert.doesNotMatch(page.data.guidePrompt,/资源/);
  assert.equal(page.data.guideDetailOpen,false);
  page.toggleGuideDetail();
  assert.equal(page.data.guideDetailOpen,true);
  assert.deepEqual(navigation,[]);
  await say(page,'直达');
  assert.deepEqual(navigation,['/pages/materials/index']);
  page.onHide();
  page.onShow();
  assert.equal(page.data.guideStep.id,'folder');
  await say(page,'画中归人');
  assert.equal(page.data.guideStep.id,'audio');
  assert.match(page.data.guideDetail,/聊天文件 \/ 音频/);
  assert.equal(page.data.guideDetailOpen,false);
  await page.guideChoice(event({step:'audio',id:'sound'}));
  assert.deepEqual(Array.from(page.data.guideReplies,(row:any)=>row.name),['15 秒','30 秒']);
  await say(page,'60秒');
  assert.equal(page.data.guideStep.id,'duration');
  assert.match(page.data.guideWarning,/音源只有 30 秒/);
  await page.guideQuickReply(event({step:'duration',id:'duration-15'}));
  assert.equal(page.data.guideStep.id,'resolution');
  assert.deepEqual(Array.from(page.data.guideOptions,(row:any)=>row.name),['480p','720p','1080p']);
  await page.guideChoice(event({step:'resolution',id:'720p'}));
  assert.equal(page.data.guideStep.id,'requirements');
  await page.guideQuickReply(event({step:'requirements',id:'skip'}));

  const requests: { route: string; body: MvTemplateInput & { pricingHash?: string } }[] = [];
  const quote = { points: 12.5, balance: 100, pricingHash: 'current', reviewSteps:true };
  let supportsReview = false;
  app.client.request = async (route: string, body: MvTemplateInput) => {
    requests.push({ route, body });
    assert.deepEqual(mvTemplateSelection(state, 'owner', body).sources.map(item => item.id), ['shot']);
    return route.endsWith('/quote') ? {...quote,reviewSteps:supportsReview} : { state };
  };

  assert.deepEqual(requests,[]);
  assert.equal(page.data.guideStep,null);
  assert.match(page.data.guideNote,/预计积分/);
  await say(page,'确认制作');
  assert.match(page.data.guideWarning,/服务器还未更新/);
  assert.deepEqual(requests.splice(0).map(request=>request.route),['/api/mv-recreations/template/quote']);
  supportsReview=true;
  await say(page,'确认制作');
  assert.equal(page.data.error, '');
  assert.deepEqual(requests.map(request => request.route), ['/api/mv-recreations/template/quote','/api/mv-recreations/template']);
  assert.equal(requests[0].body.duration, 15);
  assert.equal(requests[0].body.resolution, 720);
  assert.equal(requests[0].body.sessionId, 'work');
  assert.equal(requests[0].body.reviewSteps, true);
  assert.deepEqual(structuredClone(requests[0].body.position), { x: 32, y: 40 });

  assert.equal(requests[1].body.pricingHash, quote.pricingHash);
  assert.deepEqual(structuredClone(requests[1].body.position), { x: 32, y: 40 });
  assert.equal(page.data.workGuide,null);
});

test('a free-text example only fills the editable draft, and shortcut replies cannot affect the next question',async t=>{
  const {page,calls}=await fixture('chat');
  t.after(()=>page.onUnload());
  await say(page,'@轻喵气泡短剧');
  page.setData({prompt:'我自己的片名'});
  await page.guideQuickReply(event({step:'name',id:'example'}));
  assert.equal(page.data.prompt,'我自己的片名');
  page.setData({prompt:''});
  await page.guideQuickReply(event({step:'name',id:'example'}));
  assert.equal(page.data.prompt,'借伞的一天');
  assert.equal(page.data.guideStep.id,'name');
  await say(page,'改过的片名');
  await page.guideQuickReply(event({step:'roles',id:'default'}));
  assert.equal(page.data.guideStep.id,'script');
  await page.guideQuickReply(event({step:'name',id:'example'}));
  assert.equal(page.data.prompt,'');
  await page.guideQuickReply(event({step:'script',id:'example'}));
  assert.equal(page.data.prompt.split('\n').length,6);
  assert.equal(page.data.guideStep.id,'script');
  await page.send();
  await page.guideQuickReply(event({step:'timing',id:'timing-4'}));
  assert.equal(page.data.guideStep.id,'actions');
  await page.guideQuickReply(event({step:'actions',id:'default'}));
  assert.equal(page.data.guideStep,null);
  assert.equal(page.data.workGuide.answers.timing.label,'4 / 4 / 4 / 4 / 4 / 4 秒');
  assert.equal(calls.length,0);
});

test('attachment search only offers input materials and preserves selection when filters change',async t=>{
  const {page,state}=await fixture('chat');t.after(()=>page.onUnload());
  state.media=[
    {id:'reference',kind:'image',name:'人物参考',folderId:'refs'},
    {id:'shot',kind:'video',name:'原镜头',archive:{tags:['海边']}},
    {id:'clip',kind:'video',name:'制作节点',origin:'generated'},
    {id:'mirror',kind:'image',name:'表情样张'},
  ];
  state.mediaFolders=[{id:'refs',name:'角色参考'}];
  state.artifacts=[{id:'result',mediaId:'mirror',kind:'image',name:'表情样张'}];
  page.pick();
  assert.deepEqual(Array.from(page.data.sources,(row:any)=>row.id),['shot','reference']);
  page.sourceFolder({detail:{value:'2'}});
  assert.deepEqual(Array.from(page.data.sources,(row:any)=>row.id),['reference']);
  page.select(event({id:'reference'}));
  page.sourceFolder({detail:{value:'0'}});
  page.sourceFilter(event({id:'video'}));
  page.sourceSearch({detail:{value:'海边'}});
  assert.deepEqual(Array.from(page.data.sources,(row:any)=>row.id),['shot']);
  assert.deepEqual([...page.data.attachmentIds],['reference']);
});

test('the chat asks separately before converting the completed sticker pack into a share video',async t=>{
  const {page,state,app,platform,calls}=await fixture('chat');t.after(()=>page.onUnload());
  const project={id:'project',packId:'custom-project',previewHash:'sample-hash',ready:false,recipe:{name:'小白',mode:'dynamic'}};
  page.setData({stickerProject:project,stickerJob:{phase:'samples'}});
  app.client.request=async(route:string,body:any)=>{
    if(route.includes('/quote?'))return {points:10,pricingHash:'current'};
    if(route.endsWith('/approve')) {calls.push({route,request:body});return {state};}
    return {pack:{mode:'dynamic',defaultSceneIds:['01','02','03','04','05','06']}};
  };
  await say(page,'确认生成整套');
  assert.equal(calls[0].request.makeVideo,false);
  const job={status:'succeeded',stickerGenerationTask:{projectId:'project',makeVideo:false}};
  page.setData({stickerProject:{...project,ready:true}});
  page.showStickerVideoStep(state,job);
  assert.equal(page.data.stickerVideoReady,true);
  platform.showModal=options=>options.success({confirm:false});
  await say(page,'确认制作分享视频');
  assert.equal(calls.length,1);
  platform.showModal=options=>options.success({confirm:true});
  await say(page,'确认制作分享视频');
  assert.equal(calls[1].route,'/api/sticker-packs/custom-project/jobs');
  assert.equal(calls[1].request.task.makeVideo,true);
  assert.equal(page.data.stickerVideoReady,false);
});

test('with a character image, the sticker guide can confirm the default setup in one step',async t=>{
  const {page,state,calls}=await fixture('chat');t.after(()=>page.onUnload());
  state.media=[{id:'character',kind:'image',name:'角色图'}];
  await say(page,'帮我制作表情包分享视频');
  await page.guideChoice(event({step:'reference',id:'character'}));
  await page.guideQuickReply(event({step:'name',id:'sticker-defaults'}));
  assert.equal(page.data.guideStep,null);
  assert.equal(page.data.workGuide.answers.mode.id,'dynamic');
  assert.equal(page.data.workGuide.answers.style.label,'轻喵画风');
  assert.equal(calls.length,0);
});

test('an explicit repair in the original chat fills the prior MV inputs without starting a job', async t => {
  const { app, state, page, calls } = await fixture('chat');
  t.after(() => page.onUnload());
  state.features = { conversationModes: true };
  state.mediaFolders = [{ id: 'folder', name: '原素材' }];
  state.media = [{ id: 'audio', name: '原音源', kind: 'audio', duration: 30 }];
  state.jobs = [{ id: 'finished', sessionId: 'work', status: 'succeeded', artifactId: 'old-video', mvTask: { projectId: 'original' } }];
  const project = { id: 'original', sessionId: 'work', sourceFolderId: 'folder', audioId: 'audio', duration: 10, resolution: 480, instructions: '保留配乐' };
  const requests:any[]=[];
  app.client.request = async (route: string,body:any) => {
    if(route==='/api/mv-recreations')return { projects: [project] };
    requests.push({route,body});
    return route.endsWith('/quote')?{points:10,balance:30,pricingHash:'current',reviewSteps:true}:{state};
  };
  page.setData({ prompt: '感觉做出来的视频在抖' });
  await page.send();
  assert.equal(page.data.workPanel, null);
  assert.match(page.data.workGuide.seed.requirements, /做出来的视频在抖/);
  assert.equal(calls.length, 0);
  page.setData({ prompt: '修复刚才的视频，减少画面抖动' });
  await page.send();
  assert.equal(page.data.error, '');
  assert.equal(page.data.guideStep.id,'requirements');
  assert.equal(page.data.workGuide.revision.id,'original');
  assert.equal(requests.length,0);
  await page.guideQuickReply(event({step:'requirements',id:'use-existing'}));
  await page.confirmGuide();
  assert.equal(requests[1].body.revisionOf,'original');
  assert.equal(requests[1].body.folderId,'folder');
  assert.equal(requests[1].body.audioId,'audio');
  assert.equal(requests[1].body.duration,10);
  assert.equal(requests[1].body.resolution,480);
  assert.equal(requests[1].body.prompt,'保留配乐\n\n本次修复要求：减少画面抖动');
  assert.equal(calls.length, 0);
});

test('a short story can be made, templated and revised from the source chat', async t => {
  const { app, state, page, calls } = await fixture('chat');
  t.after(() => page.onUnload());
  const pack = { id: 'qingmao-affection-v1', defaultSceneIds: ['01','02','03','04','05','06'] };
  const captions = ['又忘了带伞？','我带了。','那你为什么还站在这？','等你忘了带。','你对我真好。','主要想找人帮忙撑。'];
  const script = captions.map((line, index) => (index % 2 ? '右：' : '左：') + line).join('\n');
  const requests: Array<[string, unknown]> = [];
  app.client.request = async (route: string, body: unknown) => {
    requests.push([route, body]);
    if (route === '/api/sticker-packs/qingmao-affection-v1') return { pack: { ...pack, items: pack.defaultSceneIds.map(id => ({ id })) } };
    if (route.endsWith('/template-draft')) return { note: { title: '借伞 · 模板草稿' } };
    if (route.endsWith('/publication-draft')) return { draft: { title: '借伞', caption: '两人的雨天', checks: ['回看气泡'] } };
    assert.fail(route);
  };
  page.setData({ prompt: '@轻喵气泡短剧\n片名：借伞\n' + script });
  await page.send();
  assert.equal(page.data.workGuide.seed.name, '借伞');
  assert.equal(calls.length, 0);
  for(const reply of ['确认','默认','确认','默认','默认','确认制作']) await say(page,reply);
  assert.equal(calls[0].route, '/api/sticker-packs/qingmao-affection-v1/jobs');
  const task = calls[0].request.task;
  assert.deepEqual(Array.from(task.captions), captions);
  assert.deepEqual(Array.from(task.dialogue.speakers), [0,1,0,1,0,1]);
  state.artifacts = [
    {id:'earlier', sessionId:'elsewhere', kind:'video'},
    {id:'story', sessionId:'work', kind:'video', sticker:{task}, coverUrl:'/cover'},
  ];
  page.setData({ prompt: '修复刚才的视频，第 2 句改成我带了两把。' });
  await page.send();
  assert.ok(page.data.workGuide.originalStory);
  assert.match(page.data.workGuide.seed.script, /右：我带了两把。/);
  for(const step of ['script','timing','actions'])await page.guideQuickReply(event({step,id:'use-existing'}));
  await page.confirmGuide();
  assert.equal(calls[1].request.task.captions[1], '我带了两把。');
  assert.deepEqual(Array.from(task.captions), captions);
  page.setData({ prompt: '修复刚才的视频，重画角色' });
  await page.send();
  assert.match(page.data.error, /修好的透明序列帧/);
  assert.equal(calls.length, 2);
  page.setData({ prompt: '把刚才的视频存成模板' });
  await page.send();
  assert.equal(requests.at(-1)?.[0], '/api/artifacts/story/template-draft');
  assert.equal(page.data.prompt, '');
  page.setData({ prompt: '准备发布刚才的视频' });
  await page.send();
  assert.equal(page.data.workPanel.type, 'publication');
  assert.deepEqual(requests.at(-1), ['/api/artifacts/story/publication-draft', undefined]);
  page.setData({ prompt: '复用刚才的视频模板' });
  await page.send();
  assert.equal(page.data.workGuide.type, 'story');
  assert.equal(page.data.workGuide.originalStory, undefined);
  assert.equal(page.data.guideStep.id, 'name');
  assert.match(page.data.workGuide.seed.script, /左：又忘了带伞/);
});

test('retry from chat targets the latest failed job in the current conversation', async t => {
  const { state, page, calls } = await fixture('chat');
  t.after(() => page.onUnload());
  state.jobs = [
    { id: 'local', sessionId: 'work', status: 'failed' },
    { id: 'elsewhere', sessionId: 'other', status: 'failed' },
  ];
  page.setData({ prompt: '重试刚才的任务' });
  await page.send();
  assert.equal(page.data.error, '');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].route, '/api/jobs/local/retry');
});

test('a completed agent reply scrolls into view when it replaces a pending row', async t => {
  const { state, page } = await fixture('chat');
  t.after(() => page.onUnload());
  state.sessions[0].messages = [{ id: 'question', role: 'user', text: '刚才的视频为什么抖？', jobId: 'reply-job' }];
  state.jobs = [{ id: 'reply-job', sessionId: 'work', status: 'running', interaction: 'chat' }];
  let scrolls = 0;
  page.scroll = () => { scrolls++; };
  page.render(state);
  const count = page.data.messages.length;
  state.sessions[0].messages.push({ id: 'answer', role: 'assistant', text: '可以先标出最明显的时间点。', jobId: 'reply-job' });
  state.jobs[0].status = 'succeeded';
  page.render(state);
  assert.equal(page.data.messages.length, count);
  assert.equal(scrolls, 2);
  page.render(state);
  assert.equal(scrolls, 2);
});

test('batch submission opens the batch from the existing server snapshot and keeps its item status', async () => {
  const { app, state, page } = await fixture('chat');
  page.setData({ prompt: '批量制作：力和运动\n日食' });
  await page.send();
  assert.equal(page.data.workGuide.type, 'batch');
  app.client.request = async (route: string, body: any) => {
    assert.equal(route, '/api/tool-batches');
    assert.equal(body.topics.join(','), '力和运动,日食');
    const items = body.topics.map((topic: string, index: number) => ({ topic, index, status: 'queued' }));
    return { state: { ...state, toolBatches: [{ id: 'batch', name: body.name, templateId: body.templateId, done: 0, count: 2, items }] } };
  };
  await page.guideChoice(event({step:'batchTemplate',id:'animated-science-video'}));
  await page.guideQuickReply(event({step:'topics',id:'use-existing'}));
  await page.confirmGuide();
  assert.equal(page.data.workBatchId, 'batch');
  assert.equal(page.data.workBatch.items[0].statusLabel, '排队中');
  assert.equal(page.data.workPanel, null);
  page.onUnload();
});

test('plain chat commands can save a note, open the material picker and open the project list', async t => {
  const { app, page, state } = await fixture('chat');
  t.after(() => page.onUnload());
  state.media = [{ id: 'own-photo', name: '自己的素材', kind: 'image', url: '/api/media/own-photo' }];
  page.setData({ prompt: '写笔记：记录待修复的转场' });
  await page.send();
  assert.equal(page.data.workGuide.type,'note');
  assert.equal(page.data.workGuide.seed.note,'记录待修复的转场');
  app.client.request=async (route:string,body:any)=>{
    assert.equal(route,'/api/creative-notes');
    assert.equal(body.title,'返修记录');
    assert.equal(body.text,'记录待修复的转场');
    return {note:{title:'返修记录'}};
  };
  await say(page,'返修记录');
  await page.guideQuickReply(event({step:'note',id:'use-existing'}));
  assert.equal(page.data.guideSubmitLabel,'确认保存');
  await page.confirmGuide();
  assert.match(page.data.workNotice,/返修记录/);
  page.setData({ prompt: '找素材' });
  await page.send();
  assert.equal(page.data.pick, true);
  assert.equal(page.data.sources[0].id, 'own-photo');
  page.closePick();
  page.setData({ prompt: '查找项目' });
  await page.send();
  assert.equal(page.data.sidebarOpen, true);
  assert.equal(page.data.sidebarFilter, 'work');
});

test('a scheduled task collects time and choices in chat before saving',async t=>{
  const {app,page}=await fixture('chat');
  t.after(()=>page.onUnload());
  const requests:any[]=[];
  app.client.request=async(route:string,body:any)=>{requests.push({route,body});return {tasks:[{id:'task'}]};};
  await say(page,'@定时任务 整理三条电影资讯');
  await say(page,'每日电影');
  await page.guideQuickReply(event({step:'schedulePrompt',id:'use-existing'}));
  await say(page,'2020-01-01 09:00');
  assert.match(page.data.guideWarning,/未来/);
  const time=new Date(Date.now()+8*3600000+86400000).toISOString().slice(0,10)+' 09:00';
  await say(page,time);
  await page.guideChoice(event({step:'frequency',id:'daily'}));
  await page.guideChoice(event({step:'interaction',id:'chat'}));
  assert.equal(requests.length,0);
  await say(page,'确认保存');
  assert.equal(requests[0].route,'/api/schedules');
  assert.equal(requests[0].body.frequency,'daily');
  assert.equal(requests[0].body.interaction,'chat');
  assert.equal(requests[0].body.nextRunAt,time.slice(0,10)+'T01:00:00.000Z');
  assert.match(page.data.workNotice,/每日电影/);
});

test('each visible @ skill starts a question without an old form or a task submission', async t=>{
  const {page,state,calls}=await fixture('chat');
  t.after(()=>page.onUnload());
  state.templates=miniRequire('./miniprogram/utils/tool-catalog');
  const entries=page.workCatalogEntries().map((row:any)=>row.id);
  for(const id of ['mv','sticker','lightmao-story','lightmao-note','lightmao-batch','lightmao-schedule'])assert.ok(entries.includes(id),id);
  for(const id of entries){
    page.setData({prompt:'',workCatalogOpen:true});
    await page.selectWorkStarter(event({id}));
    assert.ok(page.data.prompt,id);
    await page.send();
    assert.ok(page.data.guideStep?.id,id);
    assert.equal(page.data.workPanel,null,id);
    await page.cancelGuide();
  }
  assert.equal(calls.length,0);
});

test('private videos preview inline and an old account cannot restore a completed playback request', async () => {
  const { app, state, page } = await fixture();
  state.artifacts = [{ id: 'video', name: '示例成片', kind: 'video', url: '/api/artifacts/video' }];
  app.client.mediaUrl = (url: string) => 'https://example.test' + url;
  app.client.request = async (route: string, input: any) => {
    assert.equal(route, '/api/media-playback');
    assert.equal(input.id, 'video');
    return { url: '/temporary-playback' };
  };
  await page.previewWorkArtifact(event({ id: 'video' }));
  assert.equal(page.data.workPreview.kind, 'video');
  assert.equal(page.data.workPreview.path, 'https://example.test/temporary-playback');
  page.closeWorkPreview();
  let resolve!: (value: any) => void;
  app.client.request = () => new Promise(accept => { resolve = accept; });
  const pending = page.previewWorkArtifact(event({ id: 'video' }));
  app._generation++;
  page.render({ ...state, artifacts: [] });
  resolve({ url: '/old-account-playback' });
  await pending;
  assert.equal(page.data.workPreview, null);
  page.onUnload();
});
