const { active } = require('../../utils/view');
const { notify, privacy, requireLogin } = require('../../utils/page');
const { loadThumbnails } = require('../../utils/thumbnails');
const { isFilm } = require('../../utils/resource-kinds');

const statusNames = { pending: '待启动', queued: '排队中', running: '制作中', stopping: '停止中', succeeded: '已完成', failed: '未完成', cancelled: '已停止', unconfirmed: '待核对' };

function context(page) {
  const app = getApp();
  const generation = app._generation;
  const sessionId = page.data.sessionId;
  return { app, generation, sessionId, current: () => generation === app._generation && sessionId === page.data.sessionId };
}

async function run(page, action) {
  if (page.data.workBusy || !requireLogin()) return;
  const ctx = context(page);
  page.setData({ workBusy: true, error: '' });
  try {
    if (ctx.app._restored) await ctx.app.refresh();
    if (!ctx.current() || !page._visible) return;
    if (ctx.app._restored) throw Error('会话仍在同步，请稍后再试。');
    return await action(ctx);
  } catch (error) {
    if (ctx.current()) page.setData({ error: error.message || error.errMsg || '操作未完成，请重试。' });
  } finally {
    if (ctx.current()) page.setData({ workBusy: false });
  }
}

function confirm(title, content) {
  return new Promise(resolve => wx.showModal({ title, content, confirmText: '确认', success: result => resolve(result.confirm), fail: () => resolve(false) }));
}

function canContinue(page, ctx) {
  return page._visible && ctx.current();
}

// Keep a stable request ID when a response is lost and the same form is retried.
function requestId(page, type, payload) {
  const ids = page._workRequests || (page._workRequests = {});
  const key = JSON.stringify(payload);
  if (!ids[type] || ids[type].key !== key) ids[type] = { key, id: type + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2) };
  return ids[type].id;
}

function commit(ctx, response) {
  if (ctx.current() && response.state) (ctx.app.commit || ctx.app.apply).call(ctx.app, response.state);
}

function panelOptions(state) {
  const folders = state.mediaFolders || [];
  const media = state.media || [];
  return {
    folderOptions: folders.map(item => ({ id: item.id, name: item.name })),
    audioOptions: media.filter(item => ['video', 'audio'].includes(item.kind) && item.duration && item.hasAudio !== false).map(item => ({ id: item.id, name: item.name })),
    batchTemplates: (state.templates || []).filter(item => !item.output || item.output === 'video').map(({ id, name }) => ({ id, name })),
    resolutions: [480, 720, 1080],
  };
}

function panel(page, value) {
  page.setData({ workPanel: value, workPanelCommand: page.data.prompt.trim(), focus: false, error: '', workNotice: '' });
  if (wx.hideKeyboard) wx.hideKeyboard();
  page.scroll();
}

function closeCompletedPanel(page) {
  const same = page.data.prompt.trim() === page.data.workPanelCommand;
  if (same) page._recognized = null;
  page.setData(Object.assign({ workPanel: null, workPanelCommand: '' }, same ? { prompt: '', templateName: '', cursor: 0, voiceReady: false } : {}));
  page.scroll();
}

function requiredSession(ctx) {
  const session = (ctx.app.state.sessions || []).find(item => item.id === ctx.sessionId && !item.archivedAt);
  if (!session) throw Error('请先打开一个可继续使用的会话。');
  return session;
}

function lastVideo(state, sessionId) {
  return (state.artifacts || []).slice().reverse().find(item => item.sessionId === sessionId && item.kind === 'video' && isFilm(item));
}

function storyScript(task) {
  return task.captions.map((line, index) => (task.dialogue.speakers[index] === 0 ? '左：' : '右：') + line).join('\n');
}

function storyInput(form, pack) {
  const lines = form.text.trim().split(/\r?\n/).filter(line => line.trim()).map(line => /^([左右])\s*[:：]\s*(.+)$/u.exec(line.trim()));
  const beatSeconds = form.timing.trim().split(/[\s、,，/]+/u).map(Number);
  const title = form.name.trim(), roles = [form.left.trim(), form.right.trim()];
  if (!title || [...title].length > 16 || roles.some(name => !name || [...name].length > 6) || roles[0] === roles[1]) throw Error('请填写片名（最多 16 字）和两个不同的角色名（最多 6 字）。');
  if (lines.length !== 6 || lines.some(line => !line || !line[2].trim() || [...line[2].trim()].length > 18) || new Set(lines.map(line => line[1])).size !== 2) throw Error('请写六行台词，每行以「左：」或「右：」开头，台词最多 18 字，两个角色都要有台词。');
  if (beatSeconds.length !== 6 || beatSeconds.some(value => ![2.5, 3, 3.5, 4, 4.5, 5].includes(value))) throw Error('请填六个台词停留时间，每句 2.5–5 秒，以 0.5 秒为单位，用空格隔开。');
  const sceneIds = (form.actions || '').trim().split(/[\s、,，/]+/u).filter(Boolean);
  if (sceneIds.length && (sceneIds.length !== 6 || new Set(sceneIds).size !== 6 || sceneIds.some(id => !pack.items.some(item => item.id === id)))) throw Error('请填六个不同的动作编号。留空会使用模板默认动作。');
  return {
    packId: pack.id, title, makeVideo: true, bgm: Boolean(form.bgm), sceneIds: sceneIds.length ? sceneIds : pack.defaultSceneIds,
    captions: lines.map(line => line[2].trim()), dialogue: { roles, speakers: lines.map(line => line[1] === '左' ? 0 : 1), beatSeconds },
  };
}

function notePanel(note) {
  return {
    type: 'note',
    name: note && note.title || '',
    text: note && note.text || '',
  };
}

function showCurrentBatch(page, state) {
  const batch = (state.toolBatches || []).find(item => item.id === page.data.workBatchId);
  if (!batch) return;
  const batchView = { ...batch, items: batch.items.map(item => ({ ...item, statusLabel: statusNames[item.status] || item.status })) };
  if (JSON.stringify(page.data.workBatch) !== JSON.stringify(batchView)) page.setData({ workBatch: batchView });
}

async function syncProject(page, type, job) {
  if (!job || !page._visible) return;
  const ctx = context(page);
  const key = [job.id, job.status, type === 'mv' ? job.stage : ''].join(':');
  const keys = page._workProjectKeys || (page._workProjectKeys = {});
  if (keys[type] === key) return;
  keys[type] = key;
  try {
    if (type === 'sticker') {
      const { project } = await ctx.app.client.request('/api/sticker-projects/' + encodeURIComponent(job.stickerGenerationTask.projectId));
      if (!canContinue(page, ctx) || page._workProjectKeys !== keys || keys[type] !== key) return;
      const candidates = project.styleCandidates || [];
      const stage = (project.completed || []).slice(0,3).map(item => ({ ...item, name: item.name || '动作 ' + item.id, coverSource: item.thumbnailUrl, cover: '' }));
      const referenceRejected = job.failure?.code === 'STICKER_REFERENCE_UNSUITABLE' || JSON.stringify(job.failure || {}).includes('InputImageSensitiveContentDetected');
      const retryable = ['failed', 'cancelled'].includes(job.status) && job.failure?.retryable !== false && !referenceRejected && job.cancelReason !== 'superseded';
      page.setData({
        stickerProject: project,
        stickerJob: { id: job.id, phase: job.stickerGenerationTask.phase, active: active(job), retryable, referenceRejected },
        stickerCandidates: candidates.map(item => ({ ...item, name: item.label || item.name || item.id, coverSource: item.previewUrl, cover: '' })),
        stickerItems: stage,
      });
      page.showStickerVideoStep(ctx.app.state, job);
      await Promise.all([loadThumbnails(page, 'stickerCandidates', ctx.app.client), loadThumbnails(page, 'stickerItems', ctx.app.client)]);
    } else {
      const { projects } = await ctx.app.client.request('/api/mv-recreations');
      if (!canContinue(page, ctx) || page._workProjectKeys !== keys || keys[type] !== key) return;
      const project = projects.find(item => item.id === job.mvTask.projectId);
      const count = Object.keys(project?.nodeArtifacts || {}).length;
      const next = job.status==='succeeded' && project?.planHash &&
        (job.mvTask.phase==='plan' && !project.previewArtifactId ? 'preview' : job.mvTask.phase==='preview' && !project.artifactId ? 'render' : '');
      const shots = project?.plan?.shots || [];
      page.setData({mvStage:project?{id:project.id,planHash:project.planHash,count,next,complete:Boolean(project.artifactId),
        story:project.plan?.story?.trim().slice(0,120)||'',shotCount:shots.length,captionCount:project.plan?.captions?.length||0,
        previewId:project.previewArtifactId||''}:null});
    }
  } catch (error) {
    if (canContinue(page, ctx) && page._workProjectKeys === keys && keys[type] === key) delete keys[type];
  }
}

const data = {
  workPanel: null, workPanelCommand: '', workBusy: false, workNotice: '', workPreview: null,
  folderOptions: [], audioOptions: [], batchTemplates: [], resolutions: [],
  workBatchId: '', workBatch: null, batchList: [],
  stickerProject: null, stickerJob: null, stickerCandidates: [], stickerItems: [], stickerVideoReady:false, mvStage:null,
};

const methods = {
  guidePanelOptions: panelOptions,
  renderWorkTools(state, changed) {
    if (changed) {
      this._workProjectKeys = {};
      this._workRequests = {};
      this._inlineNote = null;
      this._workNotes = null;
      for (const key of ['stickerCandidates', 'stickerItems']) {
        if (this._thumbnailGenerations) this._thumbnailGenerations[key] = (this._thumbnailGenerations[key] || 0) + 1;
      }
      this.setData(data);
    }
    const current = this.data.workPanel;
    if (current?.type === 'mv') {
      const options = panelOptions(state);
      const folderId = this.data.folderOptions[current.folderIndex]?.id;
      const audioId = this.data.audioOptions[current.audioIndex]?.id;
      const folderIndex = options.folderOptions.findIndex(item => item.id === folderId);
      const audioIndex = options.audioOptions.findIndex(item => audioId ? item.id === audioId : this.data.attachmentIds.includes(item.id));
      if (JSON.stringify(options.folderOptions) !== JSON.stringify(this.data.folderOptions) || JSON.stringify(options.audioOptions) !== JSON.stringify(this.data.audioOptions) || audioIndex !== current.audioIndex) {
        this.setData({ ...options, workPanel: { ...current, folderIndex, audioIndex, quote: null } });
      }
    }
    showCurrentBatch(this, state);
    const jobs = (state.jobs || []).filter(item => item.sessionId === this.data.sessionId).slice().reverse();
    const stickerJob = jobs.find(item => item.stickerGenerationTask);
    syncProject(this, 'sticker', stickerJob);
    this.showStickerVideoStep(state, stickerJob);
    syncProject(this, 'mv', jobs.find(item => item.mvTask));
  },

  showStickerVideoStep(state, job) {
    const project = this.data.stickerProject, packId = project?.packId || 'custom-'+project?.id;
    const ready = Boolean(project?.ready && project.recipe?.mode==='dynamic' && job?.status==='succeeded' &&
      job.stickerGenerationTask?.projectId===project.id && !job.stickerGenerationTask.makeVideo &&
      !(state.jobs||[]).some(item=>item.sessionId===this.data.sessionId && item.stickerTask?.packId===packId && item.stickerTask.makeVideo && !item.stickerTask.dialogue));
    if (ready!==this.data.stickerVideoReady) this.setData({stickerVideoReady:ready});
  },

  openWorkCommand(command) {
    const state = getApp().state;
    if (command.type === 'retry') return this.retryWorkCommand();
    if (command.type === 'mv-repair') return this.openMvRepair(command.text);
    if (['video-template', 'video-publication', 'video-reuse', 'video-preview','video-download'].includes(command.type)) return this.prepareVideo(command.type);
    if (command.type==='tasks') return this.openGuidePage('tasks');
    if (command.type==='sticker-video') return this.startStickerShareVideo();
    if (command.type==='mv-stage') return this.confirmMvStage({currentTarget:{dataset:{phase:command.phase}}});
    if (command.type==='sticker-style'||command.type==='sticker-approve') {
      const project=this.data.stickerProject, job=this.data.stickerJob;
      const style=command.type==='sticker-style';
      const available=project&&job&&!job.active&&!job.referenceRejected&&project.compatible!==false;
      if(!available||(style?Boolean(project.styleSelection)||this.data.stickerCandidates.length!==2:!project.previewHash||project.ready)) {
        this.setData({error:'当前没有可以'+(style?'选择的候选画风':'确认的动作样张')+'。请先在这条对话完成上一步。'});
        return;
      }
      const id=style?this.data.stickerCandidates[command.index]?.id:undefined;
      return this.workStickerStage({currentTarget:{dataset:{action:style?'style':'approve',id}}});
    }
    if (command.type === 'story') {
      const titleLine = /^片名[：:]([^\n]+)\n/u.exec(command.text);
      panel(this, { type: 'story', name: titleLine ? titleLine[1].trim() : '', text: titleLine ? command.text.slice(titleLine[0].length) : command.text, left: '轻喵', right: '朋友', timing: '3.5 3.5 3.5 3.5 3.5 3.5', actions: '' });
      return;
    }
    if (command.type === 'assets' || command.type === 'projects') {
      this.setData({ prompt: '', templateName: '', cursor: 0, focus: false, voiceReady: false });
      if (command.type === 'assets') this.pick();
      else {
        this.setData({ sidebarFilter: 'work', sidebarQuery: '', sidebarArchived: false });
        this.openSidebar();
      }
      return;
    }
    if (command.type === 'notes') return this.listWorkNotes();
    if (command.type === 'batches') {
      this.setData({ batchList: (state.toolBatches || []).map(({ id, name, done, count }) => ({ id, name, done, count })) });
      panel(this, { type: 'batches' });
      return;
    }
    if (command.type === 'note') {
      this._inlineNote = null;
      panel(this, { ...notePanel(), text: command.text });
      return;
    }
    const options = panelOptions(state);
    this.setData(options);
    if (command.type === 'sticker') {
      panel(this, { ...command, style: command.text.slice(0, 240), name: '角色表情包' });
    } else if (command.type === 'mv') {
      const audioIndex = options.audioOptions.findIndex(item => this.data.attachmentIds.includes(item.id));
      panel(this, { ...command, folderIndex: -1, audioIndex, duration: '30', resolutionIndex: command.deliveryProfile ? 2 : 1, quote: null });
    } else {
      const scienceIndex = options.batchTemplates.findIndex(item => item.id === 'animated-science-video' || item.id === 'video-style-diagram');
      panel(this, { type: 'batch', templateIndex: Math.max(0, scienceIndex), topics: command.text });
    }
  },

  openMvRepair(feedback) {
    return run(this, async ctx => {
      const session = requiredSession(ctx);
      if (!feedback) throw Error('请告诉我哪里需要修，最好带上时间。例如「修复刚才的视频，14 秒处画面太晃」。');
      const jobs = (ctx.app.state.jobs || []).filter(job => job.sessionId === session.id);
      if (jobs.some(active)) throw Error('当前会话还有任务在运行，等它结束后就可以重剪。');
      const artifact = lastVideo(ctx.app.state, session.id);
      const story = artifact?.sticker?.task;
      if (story?.dialogue) {
        if (/抖动|太晃|在抖|有点抖|重画|换角色素材|防抖/.test(feedback)) throw Error('这条是用表情原画帧渲染的短剧。我能重新排动作、修改台词和停留时间。要修表情原画本身的抖动，需要先提供修好的透明序列帧。');
        const slower = /太快|看不清台词|看不完|放慢/.test(feedback);
        const edited = { ...story, captions: story.captions.slice() };
        const replacement = /^第\s*([1-6一二三四五六])\s*句(?:台词)?(?:换成|改成)[：:\s]*(.+)$/u.exec(feedback);
        if (replacement) {
          const index = ('一二三四五六'.indexOf(replacement[1]) + 1 || Number(replacement[1])) - 1;
          edited.captions[index] = replacement[2].trim();
        }
        this.beginTemplateGuide({type:'story',name:'短剧返修',originalStory:story,seed:{script:storyScript(edited),timing:story.dialogue.beatSeconds.map(value=>slower?Math.min(5,value+.5):value).join(' '),actions:story.sceneIds.join(' ')}},this.data.prompt.trim());
        return;
      }
      const previous = jobs.slice().reverse().find(job => job.mvTask && job.status === 'succeeded' && job.artifactId && (!artifact || job.artifactId === artifact.id));
      if (!previous) throw Error('当前成片没有可续编的短剧或 MV 工程。可以打开原项目，我可以沿用原素材重剪。只有成片时，请先补充原素材并标出问题时间。');
      const { projects } = await ctx.app.client.request('/api/mv-recreations');
      if (!canContinue(this, ctx)) return;
      const project = (projects || []).find(item => item.id === previous.mvTask.projectId && item.sessionId === session.id);
      if (!project || project.previewArtifactId === previous.artifactId || (project.artifactId && previous.artifactId !== project.artifactId)) throw Error('这是制作样片，原项目成片还不可返修。请先在原项目完成成片。');
      if (/稳像|强制防抖|逐帧防抖|恢复被遮|重画角色|补回画外/u.test(feedback)) throw Error('当前 MV 编辑器只能换镜头、调整时间或转场。逐帧稳像、重画角色或恢复被遮画面需要可用的替换镜头或分层工程。');
      const options = panelOptions(ctx.app.state);
      const folderIndex = options.folderOptions.findIndex(item => item.id === project.sourceFolderId);
      const audioIndex = options.audioOptions.findIndex(item => item.id === project.audioId);
      if (folderIndex < 0 || audioIndex < 0) throw Error('原素材文件夹或音源已不可用。可以发送「做一个音乐MV」并重新选择素材。');
      const resolutionIndex = options.resolutions.indexOf(project.resolution);
      if (resolutionIndex < 0) throw Error('这个 MV 使用的是旧版规格。可以发送「做一个音乐MV」并选择当前支持的清晰度。');
      const revision = '本次修复要求：' + feedback;
      if (revision.length > 12000) throw Error('请把本次修复要求缩短到 12000 字以内。');
      this.beginTemplateGuide({type:'mv',name:'音乐 MV 返修',fixed:project.deliveryProfile,
        revision:{id:project.id,folderId:project.sourceFolderId,audioId:project.audioId,duration:project.duration,resolution:project.resolution,instructions:project.instructions},
        seed:{requirements:feedback}},this.data.prompt.trim());
    });
  },

  retryWorkCommand() {
    const current = this.data.workPanel;
    if (current?.type === 'story') return this.startWorkStory();
    if (current?.type === 'sticker' || current?.type === 'mv') {
      this.setData({ workPanelCommand: this.data.prompt.trim() });
      return current.type === 'sticker' ? this.startWorkSticker() : this.submitWorkMv({ currentTarget: { dataset: { start: 'yes' } } });
    }
    const jobs = (getApp().state.jobs || []).filter(job => job.sessionId === this.data.sessionId);
    const latest = jobs.at(-1);
    if (latest?.stickerGenerationTask && this.data.stickerJob?.id === latest.id && this.data.stickerJob.retryable) {
      return this.workStickerStage({ currentTarget: { dataset: { action: 'retry' } } });
    }
    return run(this, async ctx => {
      requiredSession(ctx);
      if (jobs.some(active)) throw Error('当前会话还有任务在运行，等结果更新后再判断是否需要重试。');
      const retryable = latest?.status === 'failed' || (latest?.status === 'cancelled' && latest.mvTask);
      if (!retryable || latest.cancelReason === 'superseded') throw Error('当前会话没有可重试的最近任务。');
      if (latest.stickerGenerationTask || latest.failure?.retryable === false) throw Error(latest.error || '这一步暂时不能直接重试，请先查看任务提示。');
      if (!await confirm('重试刚才的任务？', '轻喵会沿用上一步的要求，按实际用量结算。') || !canContinue(this, ctx)) return;
      await ctx.app.mutate('/api/jobs/' + encodeURIComponent(latest.id) + '/retry', {});
      if (!canContinue(this, ctx)) return;
      this.setData({ prompt: '', templateName: '', cursor: 0, voiceReady: false });
      this.scroll();
    });
  },

  startWorkStory() {
    return run(this, async ctx => {
      const current = this.data.workPanel;
      if (current?.type !== 'story') return;
      const session = requiredSession(ctx);
      const packId = current.originalStory?.packId || current.packId || 'qingmao-affection-v1';
      const { pack } = await ctx.app.client.request('/api/sticker-packs/' + encodeURIComponent(packId));
      if (!canContinue(this, ctx)) return;
      const task = storyInput({ ...current, bgm: current.originalStory?.bgm }, pack);
      const original = current.originalStory;
      if (original && JSON.stringify(task) === JSON.stringify(original)) throw Error('新版设置和原版相同。请改需要修正的台词、动作或停留时间，再生成新版。');
      if (!await confirm(original ? '导出短剧新版？' : '开始制作短剧？', '将使用现有动态表情渲染横版 MP4。' + (original ? '原成片保留。' : '')) || !canContinue(this, ctx)) return;
      await ctx.app.mutate('/api/sticker-packs/' + encodeURIComponent(packId) + '/jobs', { sessionId: session.id, task, requestId: requestId(this, 'lightmao_story', { sessionId: session.id, task }) });
      if (!canContinue(this, ctx)) return;
      delete this._workRequests.lightmao_story;
      closeCompletedPanel(this);
    });
  },

  prepareVideo(type) {
    return run(this, async ctx => {
      const artifact = lastVideo(ctx.app.state, requiredSession(ctx).id);
      if (!artifact) throw Error('这条对话还没有成片。成片完成后，可以在原对话保存模板或准备发布。');
      const base = '/api/artifacts/' + encodeURIComponent(artifact.id);
      if (type === 'video-template') {
        const { note } = await ctx.app.client.request(base + '/template-draft', {});
        if (!canContinue(this, ctx)) return;
        this.setData({ workPanelCommand: this.data.prompt.trim() });
        closeCompletedPanel(this);
        this.setData({ workNotice: '已保存「' + note.title + '」。发送「查看笔记」可以查看。气泡短剧和普通音乐 MV 还可以发送「复用刚才的视频模板」套用。' });
        this.scroll();
        return;
      }
      if (type==='video-preview'||type==='video-download') return artifact.id;
      if (type === 'video-reuse') {
        const source = artifact.sticker?.task;
        if (source?.dialogue) {
          this.beginTemplateGuide({type:'story',name:'复用短剧模板',packId:source.packId,seed:{script:storyScript(source),roles:source.dialogue.roles.join('、'),timing:source.dialogue.beatSeconds.join(' '),actions:source.sceneIds.join(' ')}},this.data.prompt.trim());
          return;
        }
        const { projects } = await ctx.app.client.request('/api/mv-recreations');
        if (!canContinue(this, ctx)) return;
        const sourceProject = projects.find(item => item.sessionId === ctx.sessionId && item.artifactId === artifact.id && item.editSkill);
        if (!sourceProject) throw Error('这条成片没有可直接套用的短剧或音乐 MV 制作参数。可以打开「查看笔记」，按已保存的制作要求，新建项目。');
        this.beginTemplateGuide({type:'mv',name:'复用音乐 MV 模板',fixed:sourceProject.deliveryProfile,seed:{duration:String(sourceProject.duration),resolution:sourceProject.resolution+'p'}},this.data.prompt.trim());
        return;
      }
      const { draft } = await ctx.app.client.request(base + '/publication-draft');
      if (!canContinue(this, ctx)) return;
      panel(this, { type: 'publication', artifactId: artifact.id, hasCover: Boolean(artifact.coverUrl), draft });
    }).then(id=>{
      if(!id)return;
      this.setData({prompt:'',cursor:0,templateName:'',voiceReady:false});
      const event={currentTarget:{dataset:{id}}};
      return type==='video-preview'?this.previewWorkArtifact(event):this.saveWorkFile(event);
    });
  },

  saveGuidedSchedule() {
    return run(this,async ctx=>{
      const form=this.data.workPanel;
      if(form?.type!=='schedule')return;
      if(Date.parse(form.nextRunAt)<=Date.now())throw Error('首次执行时间已过去，请返回上一步修改。');
      const {title,prompt,nextRunAt,frequency,interaction}=form;
      await ctx.app.client.request('/api/schedules',{title,prompt,nextRunAt,frequency,interaction});
      if(!canContinue(this,ctx))return;
      this.setData({workNotice:'已保存定时任务「'+title+'」。回复「查看定时任务」可打开任务列表。'});
      closeCompletedPanel(this);
    });
  },

  copyPublication() {
    const draft = this.data.workPanel?.draft;
    if (draft) wx.setClipboardData({ data: [draft.title, draft.caption, draft.tags].filter(Boolean).join('\n') });
  },

  closeWorkPanel() { if (!this.data.workBusy) this.setData({ workPanel: null, workPanelCommand: '' }); },
  workField(event) {
    const field = event.currentTarget.dataset.field;
    if (!this.data.workPanel || this.data.workBusy) return;
    const value = event.detail.value;
    this.setData({ workPanel: { ...this.data.workPanel, [field]: field.endsWith('Index') ? Number(value) : value, quote: null } });
  },
  workStickerMode(event) {
    if (!this.data.workBusy && this.data.workPanel?.type === 'sticker') this.setData({ workPanel: { ...this.data.workPanel, mode: event.currentTarget.dataset.mode } });
  },

  startWorkSticker() {
    return run(this, async ctx => {
      const current = this.data.workPanel;
      if (!current || current.type !== 'sticker') return;
      const session = requiredSession(ctx);
      const refs = (ctx.app.state.media || []).filter(item => (current.referenceMediaId ? current.referenceMediaId===item.id : this.data.attachmentIds.includes(item.id)) && item.kind === 'image');
      if (refs.length !== 1) throw Error('请用「＋」选择一张角色参考图。');
      const recipe = { referenceMediaId: refs[0].id, name: current.name.trim() || '角色表情包', style: current.style.trim() || '保留角色的特征，做成轻喵风格表情', styleId: 'lightmao', styleSelection: 'lightmao', mode: current.mode };
      const config = await ctx.app.client.request('/api/sticker-projects/config');
      if (!canContinue(this, ctx)) return;
      if (!config.available || !Number.isFinite(config.pricing?.styleCandidates)) throw Error(config.pricingError || '表情制作暂不可用。');
      const ok = await confirm('制作两种候选画风？', '当前阶段需要 ' + config.pricing.styleCandidates + ' 积分。');
      if (!ok || !canContinue(this, ctx)) return;
      const input = { sessionId: session.id, recipe };
      const result = await ctx.app.client.request('/api/sticker-projects', { ...input, requestId: requestId(this, 'stickers', input), pricingHash: config.pricing.pricingHash });
      if (!ctx.current()) return;
      commit(ctx, result);
      delete this._workRequests.stickers;
      closeCompletedPanel(this);
    });
  },

  workStickerStage(event) {
    const action = event.currentTarget.dataset.action;
    const candidateId = event.currentTarget.dataset.id;
    return run(this, async ctx => {
      const project = this.data.stickerProject;
      const job = this.data.stickerJob;
      if (!project || project.compatible === false || !job || job.active || job.referenceRejected) return;
      requiredSession(ctx);
      const base = '/api/sticker-projects/' + encodeURIComponent(project.id);
      const phase = action === 'retry' ? job.phase : action === 'style' ? 'samples' : 'batch';
      const quote = await ctx.app.client.request(base + '/quote?phase=' + phase);
      if (!canContinue(this, ctx)) return;
      const title = action === 'style' ? '选定画风并制作样张？' : action === 'retry' ? '继续当前制作阶段？' : '确认生成整套？';
      const ok = await confirm(title, '当前阶段需要 ' + quote.points + ' 积分。');
      if (!ok || !canContinue(this, ctx) || this.data.stickerProject?.id !== project.id) return;
      if (action === 'retry' && job.retryable) {
        await ctx.app.mutate('/api/jobs/' + encodeURIComponent(job.id) + '/retry', { pricingHash: quote.pricingHash });
      } else if (action === 'style' && !project.styleSelection) {
        const item = (project.styleCandidates || []).find(row => row.id === candidateId);
        if (!item) return;
        commit(ctx, await ctx.app.client.request(base + '/style', { id: item.id, candidateHash: item.hash, pricingHash: quote.pricingHash }));
      } else if (action === 'approve' && project.previewHash && !project.ready) {
        commit(ctx, await ctx.app.client.request(base + '/approve', { previewHash: project.previewHash, makeVideo:false, bgm:false, pricingHash: quote.pricingHash }));
      }
    });
  },

  openStickerProducts() {
    const project = this.data.stickerProject;
    if (!project || !project.ready) return;
    wx.navigateTo({url:'/pages/stickers/index?packId='+encodeURIComponent(project.packId || 'custom-'+project.id)+'&sessionId='+encodeURIComponent(project.sessionId||this.data.sessionId)});
  },

  startStickerShareVideo() {
    return run(this, async ctx => {
      const project = this.data.stickerProject, sessionId = requiredSession(ctx).id;
      if (!project || !this.data.stickerVideoReady) throw Error('请先完成并预览这条对话里的整套动态表情。');
      const packId = project.packId || 'custom-'+project.id;
      const {pack} = await ctx.app.client.request('/api/sticker-packs/'+encodeURIComponent(packId));
      if (!canContinue(this,ctx)) return;
      if (!pack || pack.mode!=='dynamic' || pack.defaultSceneIds.length!==6) throw Error('这套表情暂不支持制作分享视频。');
      const task = {packId,title:Array.from(project.recipe.name).slice(0,16).join(''),makeVideo:true,bgm:true,
        sceneIds:pack.defaultSceneIds,captions:['今天，电量有点低。','那就，陪陪我嘛。','摸摸头，烦恼退退。','手给你，一起走呀。','再靠近，一点点。','好啦，又心动了。']};
      const ok = await confirm('用已确认的表情制作分享视频？','使用 6 个现有动作和默认短句，导出 24 秒视频。');
      if (!ok || !canContinue(this,ctx) || this.data.stickerProject?.id!==project.id || !this.data.stickerVideoReady) return;
      await ctx.app.mutate('/api/sticker-packs/'+encodeURIComponent(packId)+'/jobs',{sessionId,task,requestId:requestId(this,'sticker_share_video',{sessionId,task})});
      if (!ctx.current()) return;
      this.setData({stickerVideoReady:false,prompt:'',templateName:'',cursor:0});
      this.saveDraft();
      this.scroll();
    });
  },

  confirmMvStage(event) {
    const phase = event.currentTarget.dataset.phase;
    return run(this, async ctx => {
      const stage = this.data.mvStage;
      if (!stage || phase!==stage.next || !stage.planHash || this.data.running) throw Error('请先完成并查看当前 MV 阶段。');
      const input = {projectId:stage.id,planHash:stage.planHash,phase};
      const ok = await confirm(phase==='preview'?'确认分镜并制作样片？':'确认样片并导出成片？',
        phase==='preview'?'先预览这一版的剪辑和配乐，确认后再导出成片。':'按已确认的分镜和音源导出完整视频。');
      if (!ok || !canContinue(this,ctx) || this.data.mvStage?.id!==stage.id || this.data.mvStage?.planHash!==stage.planHash || this.data.mvStage?.next!==phase) return;
      commit(ctx, await ctx.app.client.request('/api/mv-recreations/'+encodeURIComponent(stage.id)+'/'+phase,
        {planHash:stage.planHash,requestId:requestId(this,'mv_review_'+phase,input)}));
      if (!ctx.current()) return;
      this.setData({prompt:'',templateName:'',cursor:0,mvStage:{...stage,next:''}});
      this.saveDraft();
      this.scroll();
    });
  },

  submitWorkMv(event) {
    const start = event.currentTarget.dataset.start === 'yes';
    return run(this, async ctx => {
      const current = this.data.workPanel;
      if (!current || current.type !== 'mv') return;
      const options = panelOptions(ctx.app.state);
      const folder = this.data.folderOptions[current.folderIndex];
      const audio = this.data.audioOptions[current.audioIndex];
      const duration = Number(current.duration), resolution = options.resolutions[current.resolutionIndex];
      if (!folder || !audio) throw Error('请选择素材文件夹和音源；音源可先用「＋」上传。');
      if (!Number.isInteger(duration) || duration < 5 || duration > 600 || !resolution) throw Error('请输入 5–600 秒的整数时长，并选择清晰度。');
      const input = {
        folderId: folder.id,
        audioId: audio.id,
        duration,
        resolution,
        prompt: current.text.trim() || '用所选素材和音源制作音乐 MV。',
        sessionId: requiredSession(ctx).id,
        position: { x: 32, y: 40 },
        ...(current.deliveryProfile ? { deliveryProfile: current.deliveryProfile } : {}),
        ...(current.revisionOf ? { revisionOf: current.revisionOf } : {}),
        ...(current.reviewSteps ? {reviewSteps:true} : {}),
      };
      const quote = await ctx.app.client.request('/api/mv-recreations/template/quote', input);
      if (!canContinue(this, ctx)) return;
      if (current.reviewSteps && quote.reviewSteps !== true) throw Error('当前服务器还未更新 MV 分步确认，请更新后再开始制作。');
      this.setData({ workPanel: { ...current, quote } });
      if (!start) return;
      if (quote.points > quote.balance) throw Error(current.repair ? '返修预计积分不足，请先补充积分。' : current.deliveryProfile ? '预计积分不足，可以减少素材或补充积分。' : '预计积分不足，可以缩短时长或减少素材。');
      if (!await confirm(current.reviewSteps?'开始制作 MV 分镜？':'开始剪辑 MV？', '预计需要 ' + quote.points + ' 积分，按实际用量结算。') || !canContinue(this, ctx)) return;
      const result = await ctx.app.client.request('/api/mv-recreations/template', { ...input, pricingHash: quote.pricingHash, requestId: requestId(this, 'music_mv', input) });
      if (!ctx.current()) return;
      commit(ctx, result);
      delete this._workRequests.music_mv;
      closeCompletedPanel(this);
    });
  },

  startWorkBatch() {
    return run(this, async ctx => {
      const current = this.data.workPanel;
      if (!current || current.type !== 'batch') return;
      const template = this.data.batchTemplates[current.templateIndex];
      const topics = current.topics.split(/\r?\n/).map(text => text.trim()).filter(Boolean);
      if (!template || topics.length < 1 || topics.length > 20 || topics.some(text => text.length > 2000)) throw Error('选一个模板，每行一个主题，每批 1–20 条。');
      if (!await confirm('制作 ' + topics.length + ' 条视频？', '使用「' + template.name + '」，按实际用量扣积分。') || !canContinue(this, ctx)) return;
      const name = (template.name + ' · ' + topics.length + ' 条视频').slice(0, 60);
      const input = { name, templateId: template.id, topics, attachmentIds: this.data.attachmentIds };
      const before = new Set((ctx.app.state.toolBatches || []).map(item => item.id));
      const result = await ctx.app.client.request('/api/tool-batches', { ...input, requestId: requestId(this, 'work_batch', input) });
      if (!ctx.current()) return;
      commit(ctx, result);
      delete this._workRequests.work_batch;
      const matches = (result.state?.toolBatches || []).filter(item => item.templateId === input.templateId && item.name === input.name && item.items.length === topics.length && item.items.every((row, index) => row.topic === topics[index]));
      const batch = matches.find(item => !before.has(item.id)) || matches[0];
      if (batch) {
        this.setData({ workBatchId: batch.id });
        showCurrentBatch(this, ctx.app.state);
      }
      closeCompletedPanel(this);
    });
  },

  openWorkBatch(event) {
    this.setData({ workBatchId: event.currentTarget.dataset.id, workPanel: null, workPanelCommand: '' });
    showCurrentBatch(this, getApp().state);
    this.scroll();
  },
  closeWorkBatch() { if (!this.data.workBusy) this.setData({ workBatchId: '', workBatch: null }); },
  workBatchAction(event) {
    const action = event.currentTarget.dataset.action;
    return run(this, async ctx => {
      const batch = this.data.workBatch;
      if (!batch || !['stop', 'resume'].includes(action)) return;
      if (action === 'resume' && (!await confirm('继续未完成的视频？', '已有的成片会保留，续做按实际用量扣积分。') || !canContinue(this, ctx))) return;
      const result = await ctx.app.client.request('/api/tool-batches/' + encodeURIComponent(batch.id) + '/' + action, {});
      if (!ctx.current()) return;
      commit(ctx, result);
      if (action === 'resume') {
        const current = (ctx.app.state.toolBatches || []).find(item => item.id === batch.id);
        for (const item of current?.items || []) {
          if (!canContinue(this, ctx)) return;
          if (item.jobId && !item.unavailable && ['failed', 'cancelled'].includes(item.status)) await ctx.app.mutate('/api/jobs/' + encodeURIComponent(item.jobId) + '/retry', {});
        }
      }
    });
  },
  openWorkBatchItem(event) { this.sidebarActivate(event); },

  listWorkNotes() {
    return run(this, async ctx => {
      const { notes } = await ctx.app.client.request('/api/creative-notes');
      if (!canContinue(this, ctx)) return;
      this._workNotes = notes;
      panel(this, { type: 'notes', notes: notes.map(({ id, title }) => ({ id, title })) });
    });
  },
  editWorkNote(event) {
    const note = (this._workNotes || []).find(item => item.id === event.currentTarget.dataset.id);
    if (!note) return;
    // Rich notes keep their existing editor so editing text cannot drop drawings or attachments.
    if (note.blocks || (note.strokes || []).length || (note.attachmentIds || []).length) {
      wx.navigateTo({ url: '/pages/notes/index?noteId=' + encodeURIComponent(note.id) });
      return;
    }
    this._inlineNote = note;
    panel(this, notePanel(note));
  },
  saveWorkNote() {
    return run(this, async ctx => {
      const current = this.data.workPanel;
      if (!current || current.type !== 'note') return;
      const text = current.text.trim();
      if (!text) throw Error('请写下笔记正文。');
      const note = this._inlineNote;
      const input = {
        title: current.name.trim() || text.split('\n')[0].slice(0, 80),
        text, kind: note?.kind || 'note',
        attachmentIds: note ? note.attachmentIds : this.data.attachmentIds,
        strokes: [], category: note?.category || '',
        ...(note?.sessionId ? { sessionId: note.sessionId } : ctx.sessionId && !note ? { sessionId: ctx.sessionId } : {}),
        ...(note ? { revision: note.revision } : {}),
      };
      const result = await ctx.app.client.request('/api/creative-notes' + (note ? '/' + encodeURIComponent(note.id) : ''), input, note ? 'PATCH' : 'POST');
      if (!ctx.current()) return;
      this.setData({ workNotice: '已保存笔记「' + result.note.title + '」' });
      closeCompletedPanel(this);
    });
  },

  previewWorkImage(event) {
    const { id, category } = event.currentTarget.dataset;
    return run(this, async ctx => {
      const item = (category === 'style' ? this.data.stickerCandidates : this.data.stickerItems).find(row => row.id === id);
      if (!item) return;
      const path = await ctx.app.client.download(item.previewUrl);
      if (canContinue(this, ctx)) this.setData({ workPreview: { id, name: item.name, path, category } });
    });
  },
  previewWorkArtifact(event) {
    const id = event.currentTarget.dataset.id;
    return run(this, async ctx => {
      const artifact = (ctx.app.state.artifacts || []).find(item => item.id === id);
      if (!artifact) throw Error('作品暂不可用，请刷新后重试。');
      if (!['video', 'image'].includes(artifact.kind)) { this.play(event); return; }
      const client = ctx.app.client;
      let path = client.previewUrl(artifact.url);
      if (!path && artifact.kind === 'video') {
        const playback = await client.request('/api/media-playback', { type: 'artifact', id });
        if (!canContinue(this, ctx)) return;
        path = client.mediaUrl(playback.url);
      }
      if (!path) path = await client.download(artifact.url);
      if (canContinue(this, ctx)) this.setData({ workPreview: { artifactId: id, kind: artifact.kind, name: artifact.name, path, category: 'artifact' } });
    });
  },
  workPreviewError() { notify(Error('预览暂不可用，请关闭后重新打开。')); },
  closeWorkPreview() { this.setData({ workPreview: null }); },
  saveWorkFile(event) {
    const kind = event.currentTarget.dataset.kind;
    return run(this, async ctx => {
      const preview = this.data.workPreview;
      const id = event.currentTarget.dataset.id || preview?.artifactId;
      const artifact = id && (ctx.app.state.artifacts || []).find(item => item.id === id);
      if (!artifact && (!preview || preview.category === 'style' || id)) return;
      if (kind === 'project' && !artifact?.projectUrl) return;
      if (kind === 'cover' && !artifact?.coverUrl) return;
      if (kind === 'cover') {
        await privacy();
        if (!canContinue(this, ctx)) return;
        const filePath = await ctx.app.client.download(artifact.coverUrl);
        if (!canContinue(this, ctx)) return;
        await new Promise((resolve, reject) => wx.saveImageToPhotosAlbum({ filePath, success: resolve, fail: reject }));
        wx.showToast({ title: '封面已保存到相册', icon: 'success' });
        return;
      }
      if (kind !== 'project' && artifact && artifact.kind === 'video' && artifact.sizeBytes > 200 * 1024 * 1024) {
        wx.navigateTo({ url: '/pages/player/index?type=artifact&id=' + encodeURIComponent(artifact.id) });
        return;
      }
      await privacy();
      if (!canContinue(this, ctx)) return;
      const filePath = artifact ? await ctx.app.client.download(kind === 'project' ? artifact.projectUrl : artifact.downloadUrl || artifact.url) : preview.path;
      if (!canContinue(this, ctx)) return;
      if (kind !== 'project' && (artifact?.kind === 'video' || artifact?.kind === 'image')) {
        const method = artifact.kind === 'video' ? 'saveVideoToPhotosAlbum' : 'saveImageToPhotosAlbum';
        await new Promise((resolve, reject) => wx[method]({ filePath, success: resolve, fail: reject }));
        wx.showToast({ title: '已保存到相册', icon: 'success' });
      } else {
        const fileName = kind === 'project' ? artifact.name.replace(/\.mp4$/i, '') + '-工程.zip' : artifact?.name || preview.name + (this.data.stickerProject?.recipe.mode === 'dynamic' ? '.gif' : '.png');
        await new Promise((resolve, reject) => wx.shareFileMessage({ filePath, fileName, success: resolve, fail: reject }));
      }
    });
  },
  learnWorkTemplate(event) {
    const id = event.currentTarget.dataset.id;
    return run(this, async ctx => {
      if (!(ctx.app.state.artifacts || []).some(item => item.id === id)) return;
      const { note } = await ctx.app.client.request('/api/artifacts/' + encodeURIComponent(id) + '/template-draft', {});
      if (!canContinue(this, ctx)) return;
      this.setData({ workNotice: '已保存「' + note.title + '」，可在对话里发送「查看笔记」打开。' });
      this.scroll();
    });
  },
};

module.exports = { data, methods };
