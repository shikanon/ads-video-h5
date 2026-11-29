const templates = [
  { id: 'sticker', label: '表情包动画视频', shortLabel:'表情包动画', prompt: '@表情包动画视频 用我选的角色图制作一套动态表情和动画成片。' },
  { id: 'science', label: '知识科普动态图视频', shortLabel:'知识科普', prompt: '@知识科普动态图视频 ' },
  { id: 'mv', label: '音乐 MV', prompt: '@音乐MV ' },
  { id: 'lightmao-story', label: '轻喵气泡短剧', prompt: '@轻喵气泡短剧 ' },
  { id: 'lightmao-mv', label: '轻喵 30 秒音乐 MV', prompt: '@轻喵30秒音乐MV ' },
  { id: 'lightmao-note', label: '写笔记', prompt: '@笔记 ' },
  { id: 'lightmao-batch', label: '批量制作', prompt: '@批量制作 ' },
  { id: 'lightmao-schedule', label: '新建定时任务', prompt: '@定时任务 ' },
];

const suggestions = [
  { id: 'edit', label: '把素材剪成故事', shortLabel:'素材剪故事', prompt: '把我选择的素材剪成 20 秒的故事短片，节奏轻快，配字幕和音乐。' },
  { id: 'explain', label: '把一个知识点讲明白', shortLabel:'讲知识点', prompt: '@知识科普动态图视频 用 45 秒讲明白什么是大模型。', hint: '用 45 秒讲明白什么是大模型' },
  { id: 'news', label: '今天 AI 圈发生了什么？', shortLabel:'AI 新闻', prompt: '制作一段 30 秒的人工智能新闻口播视频，先搜索并核验近期事件。', hint: '帮我做一条 30 秒的 AI 新闻口播视频' },
  { id: 'sticker-hint', prompt: templates[0].prompt, hint: '用我的角色图做一套动态表情和动画视频' },
];

const starts = templates.concat(suggestions);
const labeledStarts = starts.filter(item => item.label && !item.id.startsWith('lightmao-'));

function randomIndex(length) {
  return Math.floor(Math.random() * length);
}

function pickSuggestions() {
  const choices = labeledStarts.slice();
  return Array.from({ length: Math.min(3, choices.length) }, () => choices.splice(randomIndex(choices.length), 1)[0]);
}

function replaceSuggestion(visible) {
  const choices = labeledStarts.filter(item => !visible.some(current => current.id === item.id));
  if (!visible.length || !choices.length) return visible;
  const next = visible.slice();
  next[randomIndex(next.length)] = choices[randomIndex(choices.length)];
  return next;
}

function nextHint(previous) {
  const choices = suggestions.filter(item => item.hint && item.id !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
}

function studioCommand(text) {
  if (/^(?:(?:请|帮我)\s*)?(?:重试(?:刚才的任务|上一步)?|继续未完成阶段|再试一次)[。！!]?$/u.test(text)) return { type: 'retry' };
  if (/^(?:请|帮我)?(?:把)?(?:刚才的|这条|当前的)?(?:视频|成片)(?:存成|沉淀成|保存为)模板[。！!]?$/u.test(text)) return { type: 'video-template' };
  if (/^(?:请|帮我)?(?:复用|套用)(?:刚才的|这条|当前的)(?:视频|成片)(?:的)?模板[。！!]?$/u.test(text)) return { type: 'video-reuse' };
  if (/^(?:请|帮我)?(?:准备发布(?:刚才的|这条|当前的)?(?:视频|成片)|(?:刚才的|这条)(?:视频|成片)的发布文案)[。！!]?$/u.test(text)) return { type: 'video-publication' };
  const repair = /^(?:(?:请|帮我)\s*)?(?:修复|重剪)(?:刚才的|上一版的|这条|这个|当前的)(?:音乐\s*MV|MV|视频|成片)(?=$|[\s，。:：,])\s*[，。:：,]?\s*(.*)$/iu.exec(text);
  if (repair) return { type: 'mv-repair', text: repair[1].trim() };
  if (/^(?:我)?(?:感觉|觉得)?(?:刚才的|做出来的|这条)(?:视频|成片|MV).{0,80}(?:在抖|有点抖|抖动|太晃|太快|台词被挡|挡住脸)[。！!]?$/iu.test(text)) return { type: 'mv-repair', text };
  const story = /^(?:[@＠]轻喵气泡短剧|(?:帮我|请)?(?:做|制作)(?:一条|一集)?轻喵气泡短剧)(?=$|[\s，。:：])/u.exec(text);
  if (story) return { type: 'story', text: text.slice(story[0].length).replace(/^[\s：:，]+/, '') };
  const lightMv = /^(?:[@＠]轻喵\s*30\s*秒\s*音乐\s*MV|(?:帮我|请)?(?:做|制作)(?:一条)?\s*30\s*秒\s*轻喵音乐\s*MV)(?=$|[\s，。:：])/iu.exec(text);
  if (lightMv) return { type: 'mv', deliveryProfile: 'lightmao-30s-mv', text: text.slice(lightMv[0].length).replace(/^[\s：:，]+/, '') };
  const sticker = /^(?:[@＠](表情包动画视频|新角色动态表情|新角色静态表情|静态表情)(?=$|[\s，。:：])|(?:帮我|请)?(?:用.+)?(?:制作|生成|做)(?:一套|一组|一条)?(?:静态|动态)?表情包(?:分享视频|动画视频)?)/.exec(text);
  if (sticker) return { type: 'sticker', mode: /静态/.test(sticker[0]) ? 'static' : 'dynamic', text: text.slice(sticker[0].length).trim() };
  const mv = /^(?:[@＠](?:音乐\s?MV|叙事蒙太奇)(?=$|[\s，。:：])|(?:帮我|请)?(?:做|剪|制作)(?:一条|一个)?(?:音乐\s?)?MV)/i.exec(text);
  if (mv) return { type: 'mv', text: text.slice(mv[0].length).trim() };
  const note = /^(?:[@＠]笔记|写笔记|写制作笔记)(?=$|[\s:：])/.exec(text);
  if (note) return { type: 'note', text: text.slice(note[0].length).replace(/^[\s:：]+/, '') };
  const batch = /^(?:[@＠]批量制作|批量制作视频|批量制作)(?=$|[\s:：])/.exec(text);
  if (batch) return { type: 'batch', text: text.slice(batch[0].length).replace(/^[\s:：]+/, '') };
  const schedule = /^(?:[@＠]定时任务|(?:请|帮我)?(?:新建|创建|安排|设置)(?:一个)?定时任务)(?=$|[\s:：，。])/u.exec(text);
  if (schedule) return { type:'schedule',text:text.slice(schedule[0].length).replace(/^[\s:：，]+/u,'') };
  if (/^(?:查看|打开)(?:我的)?定时任务[。！!]?$/u.test(text)) return { type:'tasks' };
  if (/^(?:查看|打开)(?:刚才的|这条|最新的)(?:成片|视频)[。！!]?$/u.test(text)) return { type:'video-preview' };
  if (/^下载(?:刚才的|这条|最新的)(?:成片|视频)[。！!]?$/u.test(text)) return { type:'video-download' };
  const style = /^(?:我选|选|用)\s*第?\s*([12一二两])\s*(?:种|款|个)?画风[。！!]?$/u.exec(text);
  if (style) return {type:'sticker-style',index:/^[1一]$/u.test(style[1])?0:1};
  if (/^确认生成整套(?:表情|及成片)?[。！!]?$/u.test(text)) return {type:'sticker-approve'};
  if (/^(?:确认(?:用这套表情)?制作|用这套表情(?:做|制作)|继续制作)分享视频[。！!]?$/u.test(text)) return {type:'sticker-video'};
  if (/^确认(?:分镜(?:并)?制作样片|样片(?:并)?导出成片)[。！!]?$/u.test(text)) return {type:'mv-stage',phase:text.includes('分镜')?'preview':'render'};
  if (/^(?:[@＠]素材|找素材|添加素材|查看素材|查看资产)$/.test(text)) return { type: 'assets' };
  if (/^(?:[@＠]项目|查找项目|查找历史项目|我的作品)$/.test(text)) return { type: 'projects' };
  if (/^(?:[@＠]批量项目|查看批量项目|查看批量进度)$/.test(text)) return { type: 'batches' };
  if (/^(?:[@＠]已有笔记|打开制作笔记|查看笔记)$/.test(text)) return { type: 'notes' };
  return null;
}

const scienceMention = /^[@＠]知识科普动态图视频(?=$|\s)/;

function suggestedRequest(text) {
  return suggestions.find(item => item.hint === text)?.prompt || text;
}

function videoMessage(text, catalog) {
  if (!scienceMention.test(text)) return text;
  const topic = text.replace(scienceMention, '').trim();
  if (!topic) throw Error('先写下你想讲明白的知识点。');
  const template = ['animated-science-video', 'video-style-diagram'].find(id => catalog.some(item => item.id === id));
  if (template) return '@' + template + ' ' + topic;
  return '制作一条知识科普动态图视频，要求：' + topic;
}

function explicitWork(text) {
  const request = suggestedRequest(text);
  return request !== text || scienceMention.test(request) || Boolean(studioCommand(request)) ||
    request.split('\n').some(line => suggestions.some(item => item.label && item.prompt === line.trim()));
}

module.exports = { templates, pickSuggestions, replaceSuggestion, suggestions: suggestions.filter(item => item.label), starts, nextHint, suggestedRequest, studioCommand, videoMessage, explicitWork };
