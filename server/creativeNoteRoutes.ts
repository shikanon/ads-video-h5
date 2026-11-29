import type {Express} from 'express';
import {randomUUID} from 'node:crypto';
import {userOf,type PublicUser} from './auth';
import type {CreativeNote} from '../shared/creativeNotes';
import type {MediaItem,Artifact,Session} from '../shared/types';
import type { MvRecreation } from '../shared/mvRecreation';
import { videoDelivery } from './videoDelivery';
export function detachNoteMedia(notes:CreativeNote[],owner:string,id:string){for(const n of notes)if(n.ownerId===owner&&n.attachmentIds.includes(id)){n.attachmentIds=n.attachmentIds.filter(v=>v!==id);if(n.blocks){n.blocks=n.blocks.filter(b=>b.type!=='media'||b.mediaId!==id);if(!n.blocks.length)n.blocks=[{id:'empty-'+randomUUID(),type:'text',text:''}];}n.revision++;n.updatedAt=new Date().toISOString();}}
export function noteInput(body:any,media:MediaItem[],owner:string,sessions:Session[]=[]){
 if(!body||Object.keys(body).some(k=>!['title','text','kind','attachmentIds','strokes','revision','sessionId','category','blocks'].includes(k))||typeof body.title!=='string'||!body.title.trim()||body.title.length>80||typeof body.text!=='string'||body.text.length>20000||!['note','template','mv'].includes(body.kind)||!Array.isArray(body.attachmentIds)||body.attachmentIds.length>20||new Set(body.attachmentIds).size!==body.attachmentIds.length||!Array.isArray(body.strokes)||body.strokes.length>200)throw Error('笔记内容无效，请检查标题、正文和附件。');
 if(body.category!==undefined&&(typeof body.category!=='string'||body.category.trim().length>30))throw Error('分类名称最多30字。');
 if(body.blocks!==undefined){
  if(!Array.isArray(body.blocks)||!body.blocks.length||body.blocks.length>100)throw Error('笔记段落过多。');
  const ids=new Set<string>();
  for(const b of body.blocks){if(!b||typeof b.id!=='string'||!/^[\w-]{1,80}$/.test(b.id)||ids.has(b.id))throw Error('笔记段落无效。');ids.add(b.id);if(b.type==='text'){if(Object.keys(b).some(k=>!['id','type','text'].includes(k))||typeof b.text!=='string'||b.text.length>20000)throw Error('正文段落无效。');}else if(b.type==='media'){if(Object.keys(b).some(k=>!['id','type','mediaId'].includes(k))||!body.attachmentIds.includes(b.mediaId))throw Error('正文附件无效。');}else throw Error('笔记段落无效。');}
  if(body.blocks.filter((b:any)=>b.type==='text').map((b:any)=>b.text).join('\n')!==body.text)throw Error('笔记正文与段落不一致。');
 }
 if(body.attachmentIds.some((id:any)=>!media.some(m=>m.id===id&&m.ownerId===owner)))throw Error('附件已删除或无权使用，请重新选择。');
 if(body.sessionId!==undefined&&!sessions.some(s=>s.id===body.sessionId&&s.ownerId===owner))throw Error('项目不存在或无权使用。');
 let points=0;for(const line of body.strokes){if(!Array.isArray(line)||line.length>1000)throw Error('画稿过大。');points+=line.length;for(const p of line)if(!p||Object.keys(p).some(k=>!['x','y'].includes(k))||!['x','y'].every(k=>typeof p[k]==='number'&&Number.isFinite(p[k])&&p[k]>=0&&p[k]<=1))throw Error('画稿坐标无效。');}if(points>12000)throw Error('画稿过大，请另存一篇笔记。');
 return {...(body.sessionId?{sessionId:body.sessionId}:{}),...(body.category!==undefined?{category:body.category.trim()}:{}),...(body.blocks!==undefined?{blocks:structuredClone(body.blocks) as CreativeNote['blocks']}:{}),title:body.title.trim(),text:body.text,kind:body.kind as CreativeNote['kind'],attachmentIds:[...body.attachmentIds] as string[],strokes:structuredClone(body.strokes) as CreativeNote['strokes']};
}
export function mountCreativeNotes(app:Express,o:{state:()=>{creativeNotes?:CreativeNote[];media:MediaItem[];artifacts:Artifact[];sessions:Session[];mvRecreations?:MvRecreation[]};save:()=>Promise<void>}){
 const delivery=(artifact:Artifact)=>videoDelivery(artifact,o.state().mvRecreations?.find(p=>p.ownerId===artifact.ownerId&&p.artifactId===artifact.id),o.state().media);
 const rows=()=>o.state().creativeNotes||(o.state().creativeNotes=[]);
 const own=(u:PublicUser,id:string)=>{const n=rows().find(n=>n.ownerId===u.id&&n.id===id);if(!n)throw Object.assign(Error('笔记不存在。'),{status:404});return n;};
 const wrap=(fn:(q:any,r:any)=>Promise<void>)=>async(q:any,r:any)=>{try{await fn(q,r);}catch(e){r.status((e as any).status||400).json({error:e instanceof Error?e.message:'操作失败。'});}};
 app.get('/api/creative-notes',wrap(async(q,r)=>{const u=userOf(q);r.set('Cache-Control','no-store').json({notes:rows().filter(n=>n.ownerId===u.id).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))});}));
 app.post('/api/creative-notes',wrap(async(q,r)=>{const u=userOf(q),input=noteInput(q.body,o.state().media,u.id,o.state().sessions);if(rows().filter(n=>n.ownerId===u.id).length>=500)throw Error('请先整理已有笔记。');const at=new Date().toISOString(),note:CreativeNote={...input,id:randomUUID(),ownerId:u.id,revision:1,createdAt:at,updatedAt:at};rows().push(note);await o.save();r.status(201).json({note});}));
 app.patch('/api/creative-notes/:id',wrap(async(q,r)=>{const u=userOf(q),note=own(u,q.params.id),input=noteInput(q.body,o.state().media,u.id,o.state().sessions);if(q.body.revision!==note.revision)throw Object.assign(Error('笔记已在别处更新，请重新打开后修改。'),{status:409});if(q.body.blocks===undefined)delete note.blocks;Object.assign(note,input,{revision:note.revision+1,updatedAt:new Date().toISOString()});await o.save();r.json({note});}));
 app.patch('/api/creative-notes/:id/session',wrap(async(q,r)=>{const u=userOf(q),n=own(u,q.params.id);if(!o.state().sessions.some(s=>s.id===q.body?.sessionId&&s.ownerId===u.id))throw Error('项目不存在或无权使用。');n.sessionId=q.body.sessionId;await o.save();r.json({note:n});}));
 app.delete('/api/creative-notes/:id',wrap(async(q,r)=>{const n=own(userOf(q),q.params.id);rows().splice(rows().indexOf(n),1);await o.save();r.json({ok:true});}));
 app.post('/api/artifacts/:id/template-draft',wrap(async(q,r)=>{const u=userOf(q),a=o.state().artifacts.find(a=>a.ownerId===u.id&&a.id===q.params.id);if(!a)throw Object.assign(Error('作品不存在。'),{status:404});const existing=rows().find(n=>n.ownerId===u.id&&n.sourceArtifactId===a.id);if(existing){r.json({note:existing});return;}if(rows().filter(n=>n.ownerId===u.id).length>=500)throw Error('请先整理已有笔记。');const at=new Date().toISOString(),n:CreativeNote={id:randomUUID(),ownerId:u.id,title:(a.name+' · 模板草稿').slice(0,80),text:delivery(a).templateText||'参考作品：'+a.name+'\n用途：\n画风与构图：\n人物/场景约束：\n可替换内容：\n制作步骤：\n质检要求：\n请根据原作品实际内容补全，不确定处保留待确认。',kind:'template',sourceArtifactId:a.id,attachmentIds:Array.from(new Set([...(a.mediaId?[a.mediaId]:[]),...(o.state().sessions.find(s=>s.id===a.sessionId&&s.ownerId===u.id)?.messages.find(m=>m.id===a.messageId)?.attachmentIds||[])])).filter(id=>o.state().media.some(m=>m.id===id&&m.ownerId===u.id)).slice(0,20),strokes:[],revision:1,createdAt:at,updatedAt:at};rows().push(n);await o.save();r.status(201).json({note:n});}));
 app.get('/api/artifacts/:id/publication-draft',wrap(async(q,r)=>{
  const a=o.state().artifacts.find(a=>a.ownerId===userOf(q).id&&a.id===q.params.id&&a.kind==='video');
  if(!a||o.state().mvRecreations?.some(p=>p.ownerId===a.ownerId&&(p.previewArtifactId===a.id||Object.values(p.nodeArtifacts||{}).includes(a.id))))throw Object.assign(Error('这条视频没有可准备发布的成片。'),{status:404});
  const {templateText:_,...draft}=delivery(a);
  r.set('Cache-Control','no-store').json({draft});
 }));
 app.patch('/api/media/:id/creative-asset',wrap(async(q,r)=>{const u=userOf(q),m=o.state().media.find(m=>m.ownerId===u.id&&m.id===q.params.id);if(!m)throw Object.assign(Error('素材不存在。'),{status:404});if(m.kind!=='image'||Object.keys(q.body||{}).some(k=>!['role','identity'].includes(k))||!['character','scene',null].includes(q.body?.role)||typeof q.body.identity!=='string'||q.body.identity.length>2000)throw Error('请选择图片并填写人物或场景信息。');m.creativeAsset=q.body.role?{role:q.body.role,identity:q.body.identity}:undefined;await o.save();r.json({ok:true});}));
}
