const pages = require('../../utils/app-guide');
const { skillStarters } = require('../../utils/templates');

const text = (id, label, ask, settings = {}) => ({ id, label, ask, ...settings });
const choice = (id, label, ask, options, settings = {}) => ({ id, label, ask, options, ...settings });
const skip = { optional: true };
const source = (id, label, ask, kind, page) => ({ id, label, ask, kind, page });
const sample = (name, value) => ({ id: 'example', name, value, fill: true });
const scriptExample = [
  '左：谁把我的雨伞拿走了？',
  '右：我借了一下。',
  '左：那你手里怎么有两把？',
  '右：我怕你被雨淋。',
  '左：可是今天没下雨。',
  '右：那就一人撑一片阴凉。',
].join('\n');

function templateGuide(request, catalog, studio) {
  if (studio?.type === 'story') {
    const title = /^片名[：:]([^\n]+)\n/u.exec(studio.text);
    return { type: 'story', name: '轻喵气泡短剧', seed: { name: title?.[1]?.trim(), script: title ? studio.text.slice(title[0].length) : studio.text } };
  }
  if (studio?.type === 'mv') return { type: 'mv', name: studio.deliveryProfile ? '轻喵 30 秒音乐 MV' : '音乐 MV', fixed: studio.deliveryProfile, seed: { requirements: studio.text } };
  if (studio?.type === 'sticker') return { type: 'sticker', name: '表情包动画视频', seed: { mode: studio.mode, style: studio.text } };
  if (studio?.type === 'note') return {type:'note',name:'写笔记',seed:{note:studio.text}};
  if (studio?.type === 'batch') return {type:'batch',name:'批量制作',seed:{topics:studio.text}};
  if (studio?.type === 'schedule') return {type:'schedule',name:'新建定时任务',seed:{schedulePrompt:studio.text}};
  if (!/^[@＠]/u.test(request)) return null;
  const entries = [...skillStarters, ...catalog, { id: 'science', name: '知识科普动态图视频' }];
  const item = entries.sort((a,b) => b.name.length-a.name.length).find(row => [row.name,row.id].some(key => key && matchMention(request,key)!==null));
  if (!item) return null;
  const initial = [item.name,item.id].map(key => key && matchMention(request,key)).find(value => value !== null && value !== undefined);
  if (item.studioMode || item.output === 'sticker-pack') return { type: 'sticker', name: item.name, seed: { mode: item.studioMode || 'dynamic', style: initial } };
  if (item.mv) return { type: 'mv', name: item.name, seed: { requirements: initial } };
  const mode = ['editing','news','knowledge'].includes(item.category) ? item.category : '';
  return { type: 'creative', name: item.name, id: item.id, mode, prompt: item.prompt, seed: { topic: initial }, game: item.output === 'game' };
}

function matchMention(value, key) {
  const prefix = value.slice(1,1+key.length);
  if (prefix.toLowerCase() !== key.toLowerCase()) return null;
  const tail = value.slice(1+key.length);
  return !tail || /^[\s，。,:：]/u.test(tail) ? tail.replace(/^[\s，,:：]+/u,'').trim() : null;
}

function stepsFor(guide) {
  if(guide.type==='note')return [
    text('name','笔记标题','这篇笔记叫什么？',{maxText:80,example:sample('填入标题示例','本周创作灵感')}),
    text('note','正文','把想记下来的要点发给我。输入框「＋」可以添加相关附件。',{example:sample('填入正文示例','下期短片用轻喵做主角，开头留三秒交代场景。')}),
  ];
  if(guide.type==='batch')return [
    {id:'batchTemplate',label:'视频模板',ask:'这批视频用哪个模板？点一下，或回复模板名。',kind:'batch-template'},
    text('topics','主题列表','每行发一个主题，最多 20 条。输入框「＋」可以添加这一批共用的素材。',{maxText:20000,example:sample('填入批量主题示例','为什么月亮有圆有缺\n海水为什么是咸的')}),
  ];
  if(guide.type==='schedule')return [
    text('name','任务名称','给定时任务取个名字。',{maxText:40,example:sample('填入名称示例','每日创作简报')}),
    text('schedulePrompt','执行内容','到时间后要轻喵做什么？',{maxText:2000,example:sample('填入任务示例','整理三条值得关注的 AI 消息和对应来源。')}),
    text('scheduleAt','首次时间','按北京时间填写首次执行日期和时间，格式为 YYYY-MM-DD HH:mm。'),
    choice('frequency','重复方式','要重复运行吗？', [{id:'once',name:'仅一次'},{id:'daily',name:'每天'},{id:'weekly',name:'每周'}]),
    choice('interaction','执行方式','到时间后，用哪种方式执行？', [{id:'explore',name:'整理文字／工作简报'},{id:'create',name:'执行创作（可生成成片）'},{id:'chat',name:'对话答复'}]),
  ];
  if(guide.revision) return [text('requirements','返修要求','这条 MV 想怎么改？',{detail:'会沿用原素材、音源和规格。可以补充问题出现的时间。'})];
  if (guide.type === 'mv') return [
    source('folder','素材文件夹','先选原镜头所在的文件夹。','folder','folders'),
    { ...source('audio','音源','用哪段音源？','audio','materials'), detail:'请选择有使用权、至少 '+(guide.fixed?30:5)+' 秒的音频或带声音的视频。导入音频时，在「添加素材」选「聊天文件 / 音频」。' },
    ...(guide.fixed ? [] : [
      text('duration','时长','MV 做多长？',{defaultValue:'30',detail:'可直接输入秒数。'}),
      choice('resolution','清晰度','成片用哪档清晰度？', [
        {id:'480p',name:'480p',hint:'快速预览'},
        {id:'720p',name:'720p',hint:'日常观看'},
        {id:'1080p',name:'1080p',hint:'画面更清晰'},
      ],{defaultValue:'720p'}),
    ]),
    text('requirements','剪辑要求','想怎么剪？', {
      ...skip, skipLabel:'按默认剪法', example:sample('填入剪辑要求示例','开头先交代两个人在做什么，中间跟着音乐切换动作，结尾保留一个完整的表情。'),
      detail:guide.fixed?'成片固定为 30 秒、1080p。添加校对过的歌词时，每行用「歌词 0.50-2.50 | 一句歌词」格式。':'可以补充故事、节奏或字幕要求。',
    }),
  ];
  if (guide.type === 'sticker') return [
    source('reference','角色图','选一张主角清晰的角色图。','image','attachments'),
    text('name','套装名称','想自定义套装？可以先给它取个名字。',{defaultValue:'角色表情包',defaultLabel:'只用默认名称',detail:'用默认设置可直接确认参考图、表情类型和画风；也可以继续逐项填写。'}),
    choice('mode','产物类型','这套表情做静态还是动态？', [{id:'static',name:'静态表情',alias:'静态'},{id:'dynamic',name:'动态表情，可做分享视频',alias:'动态'}],{defaultValue:'dynamic'}),
    text('style','角色及画风要求','有什么特征要保留，或想要什么画风？',{
      ...skip, skipLabel:'沿用轻喵画风',example:sample('填入画风要求示例','保留原角色的发型和衣服，把表情画得更夸张，方便在聊天里看清。'),
    }),
  ];
  if (guide.type === 'story') return [
    ...(guide.originalStory ? [] : [
      text('name','片名','这集短剧叫什么？最多 16 个字。',{example:sample('填入片名示例','借伞的一天')}),
      text('roles','角色','左右角色分别叫什么？用顿号隔开，比如「轻喵、室友」。',{defaultValue:'轻喵、朋友',defaultLabel:'用「轻喵、朋友」'}),
    ]),
    text('script','台词','写下两个角色的六句台词。',{detail:'每行以「左：」或「右：」开头，每句最多 18 字。',example:sample('填入六句台词示例',scriptExample)}),
    text('timing','停留时间','每句台词显示多久？',{detail:'可直接输入六个停留时间。',defaultValue:'3.5 3.5 3.5 3.5 3.5 3.5'}),
    text('actions','动作','可以沿用模板的动作顺序，或输入六个不同的动作编号（01–24）。',{defaultValue:'默认动作',defaultLabel:'沿用模板动作'}),
  ];
  return [
    text('topic','主题',guide.mode === 'editing' ? '你想我怎样剪这段素材？告诉我想保留的内容或想讲的故事。' : '先告诉我这次要做的主题。',{
      example:sample('填入主题示例',guide.game ? '做一个帮轻喵接住掉落物品的小游戏' :
        guide.mode === 'editing' ? '保留讲清核心观点的片段，把重复开场和长停顿剪掉' :
        guide.mode === 'news' ? '做一期本周 AI 圈的重要消息' :
        guide.mode === 'knowledge' || ['science','animated-science-video','video-style-diagram'].includes(guide.id) ? '用动画讲清楚为什么月亮有圆有缺' : '做一条轻喵新功能的开场介绍'),
    }),
    ...(guide.mode === 'editing' ? [source('reference','原视频','选择要剪辑的原视频，保留原声需要实际原片。','video','attachments')] : []),
    text('requirements','制作要求',guide.game ? '想要什么玩法、画面风格或操作方式？' : '有指定的受众、时长、风格或字幕吗？',{
      ...skip, example:sample('填入制作要求示例',guide.game ? '奶油橙配色，用左右滑动控制角色，开局给一句操作提示。' : '给第一次接触这个话题的人看，用短句和大字幕，开头先说结论。'),
    }),
  ];
}

function optionsFor(step, state, attached, guide) {
  if (!step) return [];
  if (step.options) return step.options.map(item => typeof item === 'string' ? {id:item,name:item} : item);
  if (step.kind==='batch-template') return (state.templates||[]).filter(item=>!item.output||item.output==='video');
  if (step.kind === 'folder') return (state.mediaFolders || []).filter(folder => (state.media || []).some(m => m.folderId === folder.id && ['image','video'].includes(m.kind) && !m.character && m.libraryCollection !== 'production' && folder.mv?.referenceId !== m.id));
  const media = (state.media || []).filter(m => !m.character && !(m.libraryCollection === 'production'));
  if (step.kind === 'audio') return media.filter(m => ['audio','video'].includes(m.kind) && m.duration >= (guide?.fixed ? 30 : 5)-.03 && m.hasAudio !== false);
  if (['image','video'].includes(step.kind)) return media.filter(m => m.kind === step.kind).sort((a,b) => Number(attached.includes(b.id))-Number(attached.includes(a.id)));
  return [];
}

function durationLimit(guide, state) {
  const id = guide.answers.audio?.id;
  const duration = (state.media || []).find(item=>item.id===id)?.duration;
  return Number.isFinite(duration) ? Math.min(600,Math.floor(duration+.03)) : 600;
}

function quickReplies(step, guide, state, options) {
  if (!step) return [];
  const seed = guide.seed[step.id], replies = [];
  if (guide.type==='sticker' && step.id==='name') replies.push({id:'sticker-defaults',name:'用默认设置',value:'用默认设置'});
  if (seed && !options.some(item=>item.id===seed)) {
    replies.push({id:'use-existing',name:'沿用已填写内容',value:'确认'});
  }
  if (step.id === 'duration') {
    const limit=durationLimit(guide,state);
    const times=[15,30,60].filter(seconds=>seconds<=limit);
    if(!times.length&&limit>=5)times.push(limit);
    replies.push(...times.map(seconds=>({id:'duration-'+seconds,name:seconds+' 秒',value:String(seconds)})));
  } else if (step.id === 'timing') {
    replies.push(...[3,3.5,4].map(seconds=>({id:'timing-'+seconds,name:'每句 '+seconds+' 秒',value:Array(6).fill(seconds).join(' ')})));
  } else if (step.defaultLabel) {
    replies.push({id:'default',name:step.defaultLabel,value:step.defaultValue});
  }
  if (step.optional) replies.push({id:'skip',name:step.skipLabel||'无额外要求',value:'跳过'});
  if (step.example && !seed) replies.push(step.example);
  return replies;
}

function chooseStep(step, raw, options, seed, selectedId) {
  const answer = raw.trim();
  const useDefault = /^(?:默认|确认|就这个|沿用|用上面的)[。！!]?$/u.test(answer);
  const candidate = useDefault ? seed || step.defaultValue : answer;
  if (step.kind || step.options) {
    const normalize = value => value.replace(/^(?:我想用|我想选|我选|选择|用)\s*/u,'').replace(/^(?:「|“)|(?:」|”|吧|。)+$/gu,'').trim().toLowerCase();
    const key = normalize(candidate || '');
    const index = /^\d+$/u.test(key) ? Number(key) - 1 : -1;
    const matches = options.filter(item => normalize(item.name) === key || item.id.toLowerCase() === key || item.alias===key || (step.id==='resolution' && item.id.toLowerCase()===key+'p'));
    const item = selectedId ? options.find(item => item.id === selectedId) : options[index] || (matches.length === 1 ? matches[0] : null);
    if (!item) throw Error(matches.length > 1 ? '找到同名素材。请从下方选中对应的一项。' : '还没找到这一项。可以回复完整名称，或者选下面的一项。');
    return { id:item.id, label:item.name };
  }
  if (step.optional && /^(?:跳过|没有|无|不用|随意)[。！!]?$/u.test(answer)) return {id:'',label:'跳过'};
  if (!candidate || candidate.length > (step.maxText||10000)) throw Error('请回复这一项的具体内容，并控制在 '+(step.maxText||10000)+' 字以内。');
  if (step.id === 'name' && ([...candidate].length > (step.maxText||16) || /[\r\n]/u.test(candidate))) throw Error('名称最多 '+(step.maxText||16)+' 个字，请写成一行。');
  if (step.id==='topics') {
    const topics=candidate.split(/\r?\n/u).map(line=>line.trim()).filter(Boolean);
    if(topics.length>20||topics.some(topic=>topic.length>2000))throw Error('每批最多 20 个主题，每行最多 2000 字。');
    return {id:topics.join('\n'),label:topics.join('\n')};
  }
  if (step.id==='scheduleAt') {
    const match=/^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})$/u.exec(candidate);
    const date=match&&new Date(match[1]+'T'+match[2]+':'+match[3]+':00+08:00');
    if(!date||!Number.isFinite(date.getTime())||date.getTime()<=Date.now()||new Date(date.getTime()+8*3600000).toISOString().slice(0,16)!==match[1]+'T'+match[2]+':'+match[3])throw Error('请输入未来的北京时间，格式为 YYYY-MM-DD HH:mm。');
    return {id:date.toISOString(),label:candidate+'（北京时间）'};
  }
  if (step.id === 'duration') {
    const seconds = /^(?:做|大约|大概|剪成)?\s*(\d{1,3})\s*(?:秒|s)?(?:左右|吧)?[。！!]?$/iu.exec(candidate)?.[1];
    if (!seconds || Number(seconds)<5 || Number(seconds)>600) throw Error('请输入 5–600 秒之间的整数。');
    return {id:seconds,label:seconds+' 秒'};
  }
  if (step.id === 'roles') {
    const roles = candidate.split(/[、，,／/]/u).map(role=>role.trim());
    if (roles.length!==2 || roles.some(role=>!role || [...role].length>6) || roles[0]===roles[1]) throw Error('请用顿号隔开两个不同的角色名，每个最多 6 字。');
    return {id:roles.join('、'),label:roles.join('、')};
  }
  if (step.id === 'script') {
    const lines=candidate.split(/\r?\n/u).map(line=>/^([左右])\s*[:：]\s*(.+)$/u.exec(line.trim()));
    if (lines.length!==6 || lines.some(line=>!line || [...line[2]].length>18) || new Set(lines.map(line=>line[1])).size!==2) throw Error('需要六行「左：……」或「右：……」格式的台词，两个角色都要有台词，每句最多 18 字。');
  }
  if (step.id === 'timing') {
    const times=candidate.split(/[\s、,，/]+/u).map(Number);
    if (times.length!==6 || times.some(time=>![2.5,3,3.5,4,4.5,5].includes(time))) throw Error('请提供六个时间，每句 2.5–5 秒，以 0.5 秒为单位。');
    return {id:times.join(' '),label:times.join(' / ')+' 秒'};
  }
  if (step.id === 'actions') {
    if (candidate==='默认动作') return {id:'',label:'沿用模板默认动作'};
    const ids=candidate.split(/[\s、,，/]+/u);
    if (ids.length!==6 || new Set(ids).size!==6 || ids.some(id=>!/^(?:0[1-9]|1\d|2[0-4])$/u.test(id))) throw Error('请写六个不同的动作编号（01–24），或者回复「默认」。');
    return {id:ids.join(' '),label:ids.join(' / ')};
  }
  return {id:candidate,label:candidate};
}

module.exports = { pages, templateGuide, stepsFor, optionsFor, chooseStep, quickReplies, durationLimit };
