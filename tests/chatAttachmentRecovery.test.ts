import test from 'node:test';
import assert from 'node:assert/strict';
import {PNG} from 'pngjs';
import {startCreditServer} from './fixtures/creditServer';
import {waitFor} from './fixtures/nativeClient';
test('real upload, vision reading, text-file context and long role messages are passed to the chat model and remain owner-scoped',async t=>{
 const calls:any[]=[],f=await startCreditServer({onProviderRequest:async body=>{calls.push(body);}});t.after(()=>f.close());const cookie=await f.login(),other=await f.login('shikanon@example.test');
 const created:any=await(await f.request(cookie,'/api/sessions',{mode:'chat'})).json(),id=created.activeSessionId;
 const p=new PNG({width:64,height:512});p.data.fill(255);const bytes=PNG.sync.write(p),form=new FormData();form.append('files',new Blob([new Uint8Array(bytes)],{type:'image/png'}),'setting.png');
 const uploaded=await fetch(f.base+'/api/media',{method:'POST',headers:{Cookie:cookie},body:form});assert.equal(uploaded.status,200);const image:any=await uploaded.json(),imageId=image.uploadedMediaIds[0];
 const sent:any=await(await f.request(cookie,'/api/chat',{sessionId:id,message:'读取图片中的人物设定并开始剧情。',interaction:'chat',attachmentIds:[imageId]})).json(),job=sent.jobs.at(-1);
 await waitFor(async()=>{const state:any=await(await f.request(cookie,'/api/state')).json(),j=state.jobs.find((j:any)=>j.id===job.id);if(j.status==='failed')throw Error(JSON.stringify(j));return j.status==='succeeded';},800);
 const vision=calls.find(b=>b.tools?.some((tool:any)=>tool.function?.name==='read_picture'));assert.ok(vision);const images=vision.messages.flatMap((m:any)=>Array.isArray(m.content)?m.content.filter((part:any)=>part.type==='image_url'):[]);assert.equal(images.length,5,'long screenshots retain legibility through ordered crops');assert.ok(images.every((part:any)=>part.image_url.url.startsWith('data:image/jpeg;base64,')));
 const answer=calls.find(b=>b.tools?.some((tool:any)=>tool.function?.name==='reply'));assert.match(JSON.stringify(answer.messages),/图片实际文字：人物甲是首辅/);
 const after:any=await(await f.request(cookie,'/api/state')).json();assert.equal(after.sessions.find((s:any)=>s.id===id).messages[0].attachmentIds[0],imageId);
 const doc=new FormData();doc.append('originalName','role-setting.txt');doc.append('files',new Blob(['人物甲：首辅。人物乙：大小姐。保持人物关系和第一人称。'],{type:'application/octet-stream'}),'tmp-unknown');
 const response=await fetch(f.base+'/api/media',{method:'POST',headers:{Cookie:cookie},body:doc});assert.equal(response.status,200,await response.clone().text());const document:any=await response.json(),docId=document.uploadedMediaIds[0];assert.equal(document.media.find((m:any)=>m.id===docId).kind,'document');
 const long='继续剧情，按最初设定。'+'写作设定。'.repeat(500);assert.ok(long.length>2000);
 const next:any=await(await f.request(cookie,'/api/chat',{sessionId:id,message:long,interaction:'chat',attachmentIds:[docId]})).json(),nextId=next.jobs.at(-1).id;
 await waitFor(async()=>{const state:any=await(await f.request(cookie,'/api/state')).json();return state.jobs.find((j:any)=>j.id===nextId)?.status==='succeeded';},800);
 assert.match(JSON.stringify(calls.at(-1).messages),/保持人物关系和第一人称/);const stored:any=await(await f.request(cookie,'/api/state')).json();assert.equal(stored.sessions.find((s:any)=>s.id===id).messages.filter((m:any)=>m.role==='user').at(-1).text.length,long.length);
 assert.equal((await f.request(other,'/api/media/'+docId)).status,404);assert.equal((await f.request(cookie,'/api/chat',{sessionId:id,message:'x'.repeat(20001),interaction:'chat'})).status,400);
 const bad=new FormData();bad.append('files',new Blob([new Uint8Array(bytes.subarray(0,40))],{type:'image/png'}),'bad.png');assert.equal((await fetch(f.base+'/api/media',{method:'POST',headers:{Cookie:cookie},body:bad})).status,400);
});

test('text and screenshot help see the current mini program map and only store verified destinations',async t=>{
 const calls:any[]=[],f=await startCreditServer({chatReply:(body,readingImage)=>{
   calls.push(body);
   if(readingImage)return {text:'截图可见「素材」「制作归档」「拉片工作台」。'};
   const prompt=JSON.stringify(body.messages);
   return {sections:[],summary:'到资源的素材页，可以打开制作归档。需要现在打开吗？',navigationId:prompt.includes('不相关路径')?'/pages/unknown/index':'production'};
 }});
 t.after(()=>f.close());
 const cookie=await f.login(),state=await(await f.request(cookie,'/api/sessions',{mode:'chat'})).json(),id=state.activeSessionId;
 const png=new PNG({width:64,height:128});
 png.data.fill(255);
 const form=new FormData();
 form.append('files',new Blob([new Uint8Array(PNG.sync.write(png))],{type:'image/png'}),'materials.png');
 const upload=await fetch(f.base+'/api/media',{method:'POST',headers:{Cookie:cookie},body:form});
 assert.equal(upload.status,200);
 const screenshot=(await upload.json()).uploadedMediaIds[0];
 const ask=async(message:string,attachmentIds:string[]=[])=>{
   const response=await f.request(cookie,'/api/chat',{sessionId:id,interaction:'chat',message,attachmentIds});
   assert.ok(response.ok,await response.clone().text());
   const job=(await response.json()).jobs.at(-1);
   let result:any;
   await waitFor(async()=>{
     const current=await(await f.request(cookie,'/api/state')).json(), item=current.jobs.find((j:any)=>j.id===job.id);
     if(item.status==='failed')throw Error(JSON.stringify(item.failure));
     result=current.sessions.find((session:any)=>session.id===id).messages.find((row:any)=>row.role==='assistant'&&row.jobId===job.id);
     return item.status==='succeeded';
   },800);
   return result;
 };
 assert.equal((await ask('制作归档在哪？')).navigationId,'production');
 assert.match(JSON.stringify(calls.at(-1).messages),/当前版微信小程序位置手册/);
 assert.match(JSON.stringify(calls.at(-1).messages),/我的创作积分/);
 assert.equal((await ask('这个截图里的按钮用来做什么？',[screenshot])).navigationId,'production');
 assert.match(JSON.stringify(calls.at(-1).messages),/imageContent.*截图可见/);
 assert.equal((await ask('截图旁边能不能打开一个不相关路径？')).navigationId,undefined);
});
