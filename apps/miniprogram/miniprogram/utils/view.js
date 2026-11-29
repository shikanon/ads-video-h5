const { brandText } = require('./brand');
const {projectLinks}=require('./project-links');
const navigation = require('./app-guide');
const { isRenderPart } = require('./resource-kinds');
const active = job => ['queued', 'running', 'stopping'].includes(job.status);
const labels = { queued: '等待处理', running: '制作中', stopping: '正在停止', cancelled: '已停止', succeeded: '已完成', failed: '未完成' };
const creditKinds = { share_reward:'作品分享奖励', service_refund:'服务故障退回',signup_grant: '注册赠送', daily_checkin: '每日签到', daily_grant: '每日赠送', special_grant: '特殊账户额度', model_usage: '模型调用', usage_pending: '用量待核对' };
function beijingTime(value) {
  const at = new Date(Date.parse(value) + 8 * 3600000);
  if (!Number.isFinite(at.getTime())) return '';
  return at.toISOString().slice(0, 19).replace('T', ' ').replace(/-/g, '/');
}
function points(value) {
  if (!Number.isFinite(value)) return '0.00';
  const micros = Math.round(Math.abs(value) * 1000000), cents = Math.floor((micros + 5000) / 10000);
  const whole = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (value < 0 ? '-' : '') + whole + '.' + String(cents % 100).padStart(2, '0');
}
function jobView(job, showWorkflow) {
  return job ? { stickerProject:Boolean(job.stickerGenerationTask),stickerPhase:job.stickerGenerationTask&&job.stickerGenerationTask.phase,id: job.id, label: labels[job.status] || job.status, active: active(job), failed: job.status === 'failed', progress: Math.max(0, Math.min(100, job.status === 'succeeded' ? 100 : job.progress || 0)), stage: brandText(job.stage) || '', error: brandText(job.error) || '', workflow: (showWorkflow ? job.workflow || [] : []).slice(-40).map((step, index) => ({ id: step.callId || index, tool: step.tool, stage: step.stage, status: labels[step.status] || step.status, detail: String(brandText(step.detail) || '').slice(0, 1200), seconds: step.durationMs === undefined ? '' : (step.durationMs / 1000).toFixed(1) })) } : null;
}
function artifactView(item, client) {
  const coverSource = item.kind === 'image' ? item.url : item.coverUrl || '';
  return { id: item.id, name: brandText(item.name), kind: item.kind, date: beijingTime(item.createdAt), source: item.url, coverSource, cover: client.cachedDownload && client.cachedDownload(coverSource) || client.previewUrl(coverSource), version: item.version || 1, duration: item.kind === 'sticker-pack' && item.sticker ? item.sticker.count + ' 套表情' : item.duration ? Math.round(item.duration) + ' 秒' : '', status: item.review && item.review.status === 'needs-review' ? '需复核' : '已完成' };
}
function mediaView(item, client) {
  const coverSource = item.kind === 'image' ? item.thumbnailUrl || item.url : item.thumbnailUrl || item.shots && item.shots[0] && item.shots[0].thumbnailUrl || '';
  return { id: item.id, name: item.name, kind: item.kind, source: item.url, coverSource, cover: client.cachedDownload && client.cachedDownload(coverSource) || client.previewUrl(coverSource), duration: item.duration ? Math.round(item.duration) + ' 秒' : '', date: beijingTime(item.createdAt), author: Boolean(item.character), status: item.analysis ? '原声已分析' : '' };
}
function quietChat(job) {
  return Boolean(job && job.interaction === 'chat' && !job.template && !job.stickerGenerationTask && !job.stickerTask &&
    !['web', 'deep'].includes(job.researchMode) && !(job.workflow || []).some(step => /research|search|fetch_url|browse/.test(step.tool || '')));
}
function chatReplyText(message) {
  const paragraphs = [brandText(message.text), ...(message.parts || [])
    .filter(part => part.phase === 'commentary' && /^answer-\d+$/.test(part.id)).map(part => brandText(part.text))];
  return [...new Set(paragraphs.flatMap(text => String(text || '').split(/\n\s*\n/)).map(text => text.trim()).filter(Boolean))].join('\n\n');
}
function shortReply(text, limit, summaryFirst) {
  const firstParagraph = summaryFirst ? text.split(/\n\s*\n/, 1)[0] : text;
  if (firstParagraph.length <= limit) return firstParagraph;
  const head = firstParagraph.slice(0, limit);
  const ends = Array.from(head.matchAll(/[。！？\n]/gu));
  const end = ends.length ? ends[ends.length-1].index+1 : 0;
  return end >= limit/2 ? head.slice(0,end).trimEnd() : head.trimEnd()+'…';
}

const artifactKinds = { video:'视频', image:'图片', audio:'音频', game:'互动作品', 'sticker-pack':'表情套装', document:'文档' };
const artifactIcons = { video:'films', image:'library', audio:'voice', game:'idea', 'sticker-pack':'create', document:'library' };

function artifactCard(item, client) {
  const detail = artifactView(item, client);
  return { ...detail, kindLabel:artifactKinds[item.kind]||'文件', icon:artifactIcons[item.kind]||'library',
    playable:item.kind==='game'?'打开':'预览', canDownload:Boolean(item.downloadUrl||item.url), hasProject:Boolean(item.projectUrl) };
}

function linkedCards(state, client, ids, links) {
  const references=new Set([...(ids||[]), ...links.filter(link=>link.kind==='artifact').map(link=>link.artifactId)]);
  return [...references].map(id=>(state.artifacts||[]).find(item=>item.id===id)).filter(item=>item&&!isRenderPart(item)).map(item=>artifactCard(item,client));
}

function chatView(state, client, expanded, count, offset) {
  const session = state.sessions.find(item => item.id === state.activeSessionId);
  const all = session ? session.messages : [];
  const end = Math.max(0, all.length - (offset || 0)), start = Math.max(0, end - (count || 50));
  const messages = all.slice(start, end).map(message => {
    const job = state.jobs.find(job => job.id === message.jobId);
    const assistant = message.role === 'assistant';
    const quiet = quietChat(job), open = Boolean(expanded?.['process:'+message.id] || expanded?.[message.id]);
    const replyOpen = Boolean(expanded?.['reply:'+message.id] || expanded?.[message.id]);
    const parts = quiet ? [] : (message.parts || []).filter(part => part.phase === 'commentary' && !/^answer-\d+$/.test(part.id));
    const text = (assistant ? (message.text || !job || !active(job) ? chatReplyText(message) : '') : message.text) || '';
    const links = assistant ? projectLinks(message,job,state) : [];
    const artifacts = linkedCards(state,client,message.artifactIds,links);
    const excerpt = assistant ? shortReply(text,artifacts.length||links.length?160:320,Boolean(artifacts.length||links.length)) : shortReply(text,1600,false);
    const row = { id:message.id, role:message.role, date:beijingTime(message.createdAt), quiet,
      text:replyOpen?text:excerpt, long:excerpt!==text, replyOpen, open,
      parts:open?parts.slice(-40).map(part=>({id:part.id,text:String(brandText(part.text)||'').slice(0,20000)})):[],
      partCount:parts.length, recordCount:quiet?0:parts.length+(job?.workflow||[]).length, job:jobView(job,open&&!quiet),
      projectLinks:links.filter(link=>link.kind!=='artifact'),
      attachments:(message.attachmentIds||[]).map(id=>state.media.find(item=>item.id===id)).filter(Boolean).map(item=>mediaView(item,client)), artifacts };
    row.retryable = Boolean(assistant && job?.status === 'failed' && !job.stickerGenerationTask && job.cancelReason !== 'superseded');
    if (assistant) {
      const destination = navigation.find(item=>item.id===message.navigationId&&(item.route||item.action));
      if(destination)row.navigation={id:destination.id,name:destination.name};
    }
    return row;
  });
  const currentJobs = state.jobs.filter(job => job.sessionId === state.activeSessionId && active(job));
  if (end === all.length) for (const job of currentJobs) {
    if (!all.some(m => m.role === 'assistant' && m.jobId === job.id)) {
      const links=projectLinks({},job,state);
      messages.push({ id: 'pending-' + job.id, role: 'assistant', date: '', quiet: quietChat(job), text: '', long: false, open: false, parts: [], partCount: 0, recordCount: 0, job: jobView(job, false), projectLinks:links.filter(link=>link.kind!=='artifact'), artifacts:linkedCards(state,client,[],links) });
    }
  }
  return { sessionId: state.activeSessionId, title: session && session.title || '新会话', messages, hasOlder: start > 0, hasNewer: end < all.length, empty: !all.length, running: currentJobs.length > 0, balance: points(state.credits && state.credits.balance || 0), insufficient: Boolean(state.credits && state.credits.balance <= 0) };
}
function walletView(wallet) { return Object.assign({}, wallet, { balanceText: points(wallet.balance), dailyText: points(wallet.dailyGrant), registrationText: points(wallet.registrationGrant), spentText: points(wallet.totalSpent), reservedText:points(wallet.reserved||0) }); }
function entryView(entry) { return { id: entry.id, label: entry.imageCount ? '表情图片生成' : creditKinds[entry.kind] || entry.kind, date: beijingTime(entry.at), positive: entry.points > 0, amount: (entry.points > 0 ? '+' : '') + points(entry.points), usage: entry.imageCount && entry.imagePrice ? entry.imageCount + ' 张 · ' + points(entry.imagePrice.rmbPerImage / .001) + ' 积分/张' : entry.usage ? '输入 / 输出 / 缓存：' + entry.usage.input + ' / ' + entry.usage.output + ' / ' + entry.usage.cachedInput + ' token' : '' }; }
module.exports = { active, points, beijingTime, jobView, chatView, artifactView, mediaView, walletView, entryView };
