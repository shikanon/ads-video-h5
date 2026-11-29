import type { VideoTemplate } from '../shared/videoTemplates';
import { Type } from 'typebox';
import type { AgentTool } from '@earendil-works/pi-agent-core';
export interface PublicSkill { id:string;name:string;category:string;needs:string;delivers:string;entry:string;status:'available'|'needs-configuration';limit:string; }
export function isReferenceVideoInquiry(prompt: string) {
  const mentionsReference = /参考(?:的视频|视频|片)|拉片|MV\s*复刻|别人(?:的|给的|拍的|剪的)视频/iu.test(prompt);
  const asksAboutOurEditing = /(?:你|轻喵|小程序).{0,30}(?:剪法|剪辑手法|剪辑方式)/u.test(prompt);
  return (mentionsReference || asksAboutOurEditing) &&
    /能不能|能否|支持|会不会|(?:能|会|可以)(?:自动)?(?:识别|分析|看出|学|借鉴|复用|照着)|怎么|如何|在哪|哪里|什么|介绍|区别|吗[？?。！!\s]*$/u.test(prompt);
}
export function isCapabilityInquiry(prompt:string){return isReferenceVideoInquiry(prompt)||/(?:你|轻喵|小程序).{0,12}(?:能做什么|会做什么|有什么功能|有哪些功能|有哪些技能|有哪些模板|支持哪些|能帮我做什么)|(?:介绍|列出|看看).{0,8}(?:你的|轻喵的).{0,8}(?:技能|功能|模板)/i.test(prompt);}
export function publicSkillGuide(templates:VideoTemplate[],ready:{text:boolean;image:boolean;audio:boolean;understanding?:boolean;game?:boolean}):PublicSkill[]{
  const skills:PublicSkill[]=[
    {id:'lightmao-story',name:'轻喵气泡短剧',category:'剧情动画',needs:'片名、两个角色名、左／右角色的六句原创台词',delivers:'使用现有轻喵表情动作的横版 MP4、封面和可编辑工程',entry:'在小程序对话发送「@轻喵气泡短剧」，填写台词，核对后点「制作六句短剧」',status:'available',limit:'可以调台词、动作顺序和停留时间；如原画帧抖动，需要先提供修好后的透明序列帧'},
    {id:'lightmao-30s-mv',name:'轻喵 30 秒音乐 MV',category:'音乐MV',needs:'原素材文件夹、已获发布授权的音源；可选已校对的歌词和时间码',delivers:'30 秒横版 1080p 成片，可在对话准备发布与保留模板',entry:'在小程序对话发送「@轻喵30秒音乐MV」，选择素材和音源，核对预计积分后提交',status:ready.text&&ready.understanding?'available':'needs-configuration',limit:'可以用原素材重剪；文件播放、画面观感和发布授权需要逐项核对。无已校对时间码时保留无歌词版'},
    {id:'film-analysis',name:'拉片分析',category:'素材分析',needs:'一段已导入素材库的参考视频',delivers:'镜头起止时间、场景、景别、构图、抽帧可见的画面变化和每个镜头的复用建议',entry:'「资源 → 素材 → 拉片工作台」，选视频后点「开始拉片分析」',status:ready.understanding?'available':'needs-configuration',limit:'自动检测边界和抽帧解读需要预览核对，抽帧不足时应明确无法判断'},
    {id:'qingjian-mv-recreation',name:'原素材MV复刻',category:'音乐MV',needs:'参考视频、配乐和自己的原素材',delivers:'参考片的构图、叙事顺序和可见转场等剪辑方式，可为原素材生成可修改的分镜、样片和整片',entry:'已有复刻项目点「查看MV复刻项目」；新项目可进入「MV 复刻」，分别选参考片、配乐和原素材',status:ready.text&&ready.understanding?'available':'needs-configuration',limit:'普通复刻主要支持硬切和短叠化，先确认分镜和样片；精确卡点、复杂特效和逐帧运镜需人工核对，参考片仅用于分析'},
    {id:'research',name:'联网查证与深度探索',category:'研究',needs:'问题、领域或来源链接',delivers:'带原文依据与限制的答复',entry:'在对话输入框上方点「联网搜索」或「深度探索」，输入问题并发送',status:ready.text?'available':'needs-configuration',limit:'以本轮实际检索为准，不承诺已读取不可访问网页'},
    {id:'qingjian-hot-video',name:'热点新闻图解',category:'新闻',needs:'领域、主题、时效要求；不强制上传素材',delivers:'核验后的脚本、图解、旁白与视频',entry:'在轻喵对话说「制作一个新闻资讯视频，主题……」并发送',status:ready.text&&ready.audio?'available':'needs-configuration',limit:'时效和证据不足会明确报告；不自动发抖音'},
    {id:'qingjian-teaching-video',name:'知识教学视频',category:'知识',needs:'知识点、受众和大致时长',delivers:'有依据的讲解、图解、旁白与成片',entry:'在对话输入框旁点「@」选「知识科普动态图视频」，写下知识点并发送',status:ready.text&&ready.audio?'available':'needs-configuration',limit:'没有真实实验不能宣称实测'},
    {id:'qingjian-talking-head-edit',name:'口播精剪',category:'素材剪辑',needs:'用户选择的原片和剪辑要求',delivers:'保留原声的剪辑成片与制作记录',entry:'在对话里用「＋」选原片，再发送原声、节奏和字幕要求',status:ready.text?'available':'needs-configuration',limit:'必须提供原片；不会凭空知道未分析的原话'},
    {id:'qingjian-narrative-rebuild',name:'叙事重构',category:'素材剪辑',needs:'选定素材与要讲的故事',delivers:'重新编排的镜头、叙事与视频',entry:'在对话里用「＋」选素材，再告诉轻喵要讲的故事',status:ready.text?'available':'needs-configuration',limit:'不得把生成示意当原始实拍'},
    {id:'sticker-studio',name:'轻喵表情包画风',category:'表情',needs:'一张清晰且能确定单个主角的新角色图、套装名称',delivers:'先检查参考图，参考轻喵24张表情制作两种候选画风；用户点选一种后生成3个样张，确认后制作同一画风的24个静态或动态表情',entry:'在轻喵对话里点「@」选「表情包动画视频」并发送，再点「选角色图」和「制作候选画风」',status:ready.image?'available':'needs-configuration',limit:'逐阶段使用用户积分；未选择画风不生成动作，未确认样张不扩整套；无法辨认主角时说明可见问题并建议替换图片，不能仅看文件名断言可生成，不承诺供应商一定接受'},
    {id:'qingjian-author-avatar',name:'作者形象动画',category:'形象',needs:'角色参考图或符合要求的透明序列帧',delivers:'可用于视频的透明形象动画轨道',entry:'素材/作者形象入口',status:ready.image?'available':'needs-configuration',limit:'生成需图片模型，导入素材仍需技术校验'},
  ];
  for (const template of templates.filter(item => item.output !== 'sticker-pack')) {
    const skillName = template.id === 'animated-science-video' ? '知识科普动态图视频' : template.name;
    const readyToCreate = ready.text && (!template.defaults.narration || ready.audio) && (template.output !== 'game' || ready.game);
    skills.push({
      id: template.id, name: template.name, category: template.output === 'game' ? '游戏' : template.id === 'daily-ai-frontier' ? '新闻' : '创作工具',
      needs: '主题、受众和创作要求', delivers: template.description,
      entry: '在轻喵对话点「@」选「' + skillName + '」，补充要求后发送',
      status: readyToCreate ? 'available' : 'needs-configuration',
      limit: template.output === 'game' ? '需后台游戏构建环境，不能声称只靠文本模型就已可玩' : '按当前后台配置执行；介绍能力不会启动任务',
    });
  }
  return skills;
}
export function skillGuideTool(guide:PublicSkill[]):AgentTool{
  return {name:'list_skills',label:'查看轻喵当前创作能力',description:'用户问能做什么、有哪些模板、怎么开始或哪个功能适合时，读取实际技能目录。只读，不搜索网页、不启动制作。',parameters:Type.Object({keyword:Type.Optional(Type.String({maxLength:80}))}),execute:async(_id,args)=>{const keyword=String((args as {keyword?:string}).keyword||'').trim().toLowerCase();const found=keyword?guide.filter(item=>JSON.stringify(item).toLowerCase().includes(keyword)):guide;return {content:[{type:'text',text:JSON.stringify({skills:found,notAnExecutionReceipt:true})}],details:{count:found.length}};}};
}
