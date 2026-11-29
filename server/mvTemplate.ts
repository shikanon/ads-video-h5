import {createHash} from 'node:crypto';
import type {MediaItem} from '../shared/types';
import type {MediaFolder} from '../shared/mediaFolders';
import type {TokenPrice} from '../shared/creditTypes';
import {tokenCostMicros,POINT_MICROS} from './tokenPricing';
import type {MvRecreation, MvCaption} from '../shared/mvRecreation';
export interface MvTemplateInput {folderId:string;audioId:string;duration:number;resolution:480|720|1080;prompt:string;sessionId:string;position:{x:number;y:number};deliveryProfile?:'lightmao-30s-mv';revisionOf?:string;reviewSteps?:boolean}
export function confirmedLyricLines(prompt:string, duration:number):MvCaption[] {
 const captions:MvCaption[]=[];
 for(const line of prompt.split(/\r?\n/)){
  if(!/^\s*歌词\s+/.test(line))continue;
  const match=/^\s*歌词\s+(\d+(?:\.\d{1,3})?)\s*[-–]\s*(\d+(?:\.\d{1,3})?)\s*[|｜]\s*(\S.*)$/u.exec(line);
  if(!match)throw Error('校对过的歌词请每行用「歌词 0.50-2.50 | 这一句歌词」格式填写。');
  const start=Number(match[1]),end=Number(match[2]),text=match[3].trim();
  if(start<(captions.at(-1)?.end||0)||end<=start||end>duration||Array.from(text).length>18||captions.length>=100)throw Error('歌词时间需按顺序填写，不能重叠或超过视频时长，每行最多 18 字。');
  captions.push({kind:'lyric',start,end,text});
 }
 return captions;
}
export function mvTemplateSelection(state:{media:MediaItem[];mediaFolders?:MediaFolder[];mvRecreations?:MvRecreation[]},ownerId:string,b:MvTemplateInput){
 if(!b||typeof b.folderId!=='string'||typeof b.audioId!=='string'||!Number.isInteger(b.duration)||b.duration<5||b.duration>600||![480,720,1080].includes(b.resolution)||typeof b.prompt!=='string'||!b.prompt.trim()||b.prompt.length>12000||typeof b.sessionId!=='string'||!b.position||![b.position.x,b.position.y].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e9))throw Error('请选择素材文件夹、自己的音源、5–600秒时长及清晰度。');
 if(b.reviewSteps!==undefined&&typeof b.reviewSteps!=='boolean')throw Error('请重新确认 MV 制作方式。');
 const folder=state.mediaFolders?.find(f=>f.ownerId===ownerId&&f.id===b.folderId),audio=state.media.find(m=>m.ownerId===ownerId&&m.id===b.audioId&&['audio','video'].includes(m.kind));
 if(!folder)throw Error('素材文件夹不存在，请重新选择。');
 if(!audio?.duration||audio.duration<b.duration-.03||audio.hasAudio===false)throw Error('所选音源没有有效声音或时长不足，请添加覆盖目标时长的音源。');
 if(b.deliveryProfile!==undefined){
  if(b.deliveryProfile!=='lightmao-30s-mv'||b.duration!==30||b.resolution!==1080)throw Error('轻喵 30 秒音乐 MV 模板使用横版 1080p 和固定 30 秒时长。');
  confirmedLyricLines(b.prompt,b.duration);
 }
 const original=b.revisionOf===undefined?undefined:state.mvRecreations?.find(p=>p.id===b.revisionOf&&p.ownerId===ownerId&&p.sessionId===b.sessionId&&p.artifactId&&p.editSkill);
 if(b.revisionOf!==undefined&&!original)throw Error('这条对话里找不到可续编的原 MV 工程。');
 if(original&&(original.audioId!==b.audioId||original.sourceFolderId!==b.folderId||original.duration!==b.duration||original.resolution!==b.resolution))throw Error('返修需沿用原素材、音源、时长和画幅。想更换这些设置，可以开始一条新 MV。');
 const sources=state.media.filter(m=>m.ownerId===ownerId&&m.folderId===folder.id&&['image','video'].includes(m.kind)&&m.id!==audio.id&&m.id!==folder.mv?.referenceId&&m.libraryCollection!=='production'&&(!original||original.sourceIds.includes(m.id)));
 if(original&&sources.length!==original.sourceIds.length)throw Error('部分原始镜头已删除或移出原文件夹。请恢复素材后再修，或用可用素材制作新版本。');
 if(!sources.length||sources.length>100)throw Error('文件夹需有1–100个图片或视频原素材。参考成片和制作中间文件不作原素材。');
 return {folder,audio,sources,original};
}
// A transparent estimate, never a per-second debit. Settlement uses provider
// usage. Sparse-frame analysis is a fixed cost; lyrics and planning grow with
// duration. Resolution changes local rendering, not the token tariff.
export function estimateMvCredits(sources:MediaItem[],duration:number,vision:TokenPrice,text:TokenPrice,recognizeLyrics=true){
 const cost=(p:TokenPrice,input:number,output:number,audioInput=0)=>tokenCostMicros({input,output,audioInput,cachedInput:0,cachedAudioInput:0},p);
 const analysis=sources.reduce((sum,m)=>sum+cost(vision,1000+(m.kind==='image'?1:3)*1024,1800),0);
 const lyrics=recognizeLyrics?cost(vision,Math.ceil(duration*50)+Math.ceil(duration/20)*700,Math.ceil(duration/20)*1600,vision.audioInput===undefined?0:Math.ceil(duration*50)):0;
 const planning=cost(text,2000+sources.length*1000,Math.min(16000,1200+Math.ceil(duration/3)*180));
 return Math.ceil((analysis+lyrics+planning)/POINT_MICROS*100)/100;
}
export function mvTemplatePriceHash(vision:TokenPrice,text:TokenPrice){return createHash('sha256').update(JSON.stringify([vision,text])).digest('hex');}
