import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {PNG} from 'pngjs';
import {startCreditServer} from './fixtures/creditServer';
import {defaultStickerTask, loadStickerPack} from '../server/stickerPacks';
import {probeVideo, runFFmpeg} from '../server/core';

async function waitForJob(f:Awaited<ReturnType<typeof startCreditServer>>, cookie:string, jobId:string) {
  for(let i=0;i<1600;i++){
    const state=await(await f.request(cookie,'/api/state')).json();
    const job=state.jobs.find((row:any)=>row.id===jobId);
    if(job&&!['queued','running','stopping','pending'].includes(job.status)){
      assert.equal(job.status,'succeeded',JSON.stringify(job.failure || job.error));
      return {job,state};
    }
    await new Promise(resolve=>setTimeout(resolve,250));
  }
  assert.fail('渲染超时');
}

async function waitForVideo(f:Awaited<ReturnType<typeof startCreditServer>>, cookie:string, sessionId:string, jobId:string) {
  const {job,state}=await waitForJob(f,cookie,jobId);
  const video=state.artifacts.find((row:any)=>row.id===job.artifactId);
  assert.equal(video?.sessionId,sessionId);
  assert.equal(video.kind,'video');
  return video;
}

test('dialogue template renders six alternating speaker beats and a repair preserves the prior version',{timeout:780000},async t=>{
  const f=await startCreditServer();
  t.after(()=>f.close());
  const cookie=await f.login(),other=await f.login('shikanon@example.test');
  const {activeSessionId:sessionId}=await(await f.request(cookie,'/api/sessions',{})).json();
  const pack=await loadStickerPack(), base=defaultStickerTask(pack);
  const task={...base,title:'借伞一小时',bgm:false,captions:['你怎么抱着伞，窗外又没下雨？','说好借一小时，我在练习归还。','你练了三天，到底什么时候还？','再给我一小时，这次是真话。','你昨天也是这么说的。','那把伞是你的，倒计时是我的。'],
    dialogue:{roles:['轻喵','室友'],speakers:[0,1,0,1,0,1],beatSeconds:[2.5,2.5,2.5,2.5,2.5,2.5]}};
  const submit=async (value:typeof task,requestId:string)=>{
    const response=await f.request(cookie,'/api/sticker-packs/'+pack.id+'/jobs',{sessionId,requestId,task:value});
    assert.equal(response.status,202,await response.clone().text());
    return (await response.json()).stickerJobId;
  };
  const first=await waitForVideo(f,cookie,sessionId,await submit(task,'lightmao_story_test_01'));
  assert.equal(first.duration,15);
  assert.equal(first.sticker.width,1920);
  assert.equal(first.sticker.height,1080);
  assert.equal(first.template.technicalPassed,true);
  assert.equal(first.template.userAccepted,false);
  assert.equal((await f.request(cookie,first.coverUrl)).status,200);
  assert.equal((await f.request(cookie,first.projectUrl)).status,200);
  const movie=path.join(f.directory,'story.mp4');
  await writeFile(movie,Buffer.from(await (await f.request(cookie,first.url)).arrayBuffer()));
  const frameAt=async (seconds:number) => {
    const image=path.join(f.directory,'story-'+seconds+'.png');
    await runFFmpeg(['-v','error','-y','-ss',String(seconds),'-i',movie,'-frames:v','1',image]);
    return PNG.sync.read(await readFile(image));
  };
  const [left0,left1,right0,right1]=await Promise.all([.1,.8,2.6,3.3].map(frameAt));
  const change=(a:PNG,b:PNG,center:number)=>{
    let total=0;
    for(let y=385;y<870;y+=4)for(let x=center-237;x<center+237;x+=4){
      const offset=(y*a.width+x)*4;
      total+=Math.abs(a.data[offset]-b.data[offset])+Math.abs(a.data[offset+1]-b.data[offset+1])+Math.abs(a.data[offset+2]-b.data[offset+2]);
    }
    return total;
  };
  assert.ok(change(left0,left1,495)>3*change(left0,left1,1425)+1000);
  assert.ok(change(right0,right1,1425)>3*change(right0,right1,495)+1000);
  const baseUrl='/api/artifacts/'+first.id, draft=await(await f.request(cookie,baseUrl+'/publication-draft')).json();
  assert.equal(draft.draft.title,task.title);
  assert.match(draft.draft.checks.join(' '),/气泡遮挡/);
  assert.equal((await f.request(other,baseUrl+'/publication-draft')).status,404);
  const note=await(await f.request(cookie,baseUrl+'/template-draft',{})).json();
  assert.match(note.note.text,/@轻喵气泡短剧/);
  assert.ok(note.note.text.includes(task.captions[0]));
  assert.equal((await(await f.request(cookie,baseUrl+'/template-draft',{})).json()).note.id,note.note.id);
  const revised={...task,dialogue:{...task.dialogue,beatSeconds:[3,2.5,2.5,2.5,2.5,2.5]}};
  const second=await waitForVideo(f,cookie,sessionId,await submit(revised,'lightmao_story_test_02'));
  assert.notEqual(second.id,first.id);
  assert.equal(second.duration,15.5);
  assert.equal((await f.request(cookie,first.downloadUrl)).status,200);
  const output=process.env.LIGHTMAO_VIDEO_TEST_OUTPUT;
  if(output){
    await mkdir(output,{recursive:true});
    const video=path.join(output,'气泡短剧-首版.mp4');
    await writeFile(video,await readFile(movie));
    await writeFile(path.join(output,'气泡短剧-返修版.mp4'),Buffer.from(await (await f.request(cookie,second.url)).arrayBuffer()));
    await writeFile(path.join(output,'气泡短剧-封面.png'),Buffer.from(await (await f.request(cookie,first.coverUrl)).arrayBuffer()));
    await writeFile(path.join(output,'气泡短剧-可编辑工程.zip'),Buffer.from(await (await f.request(cookie,second.projectUrl)).arrayBuffer()));
  }
});

test('the fixed 30-second MV uses confirmed lyrics, then re-edits real footage from the same project',{timeout:230000},async t=>{
  const f=await startCreditServer({structuredReply:body=>{
    const first=body.messages[1].content[0];
    assert.notEqual(first.type,'input_audio');
    const data=JSON.parse(first.text);
    if(!data.sources)return {description:'原素材两段分别是蓝色与橙色画面。'};
    const shots=data.revision
      ? [{start:16,duration:14},{start:0,duration:16}]
      : [{start:0,duration:16},{start:16,duration:14}];
    return {story:'测试镜头顺序',shots:shots.map(shot=>({...shot,sourceId:data.sources[0].id,chapter:'镜头',reason:'验证片段顺序',transition:'cut'})),captions:[],limitations:[]};
  },prepare:async dir=>{
    await mkdir(path.join(dir,'media'),{recursive:true});
    await runFFmpeg(['-v','error','-y','-filter_complex_threads','1','-f','lavfi','-i','color=blue:s=160x90:d=16:r=30','-f','lavfi','-i','color=orange:s=160x90:d=14:r=30','-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0','-c:v','libx264','-threads','1','-f','mp4',path.join(dir,'media','video-fixture')]);
    await runFFmpeg(['-v','error','-y','-f','lavfi','-i','sine=frequency=440:duration=30','-c:a','pcm_s16le','-f','wav',path.join(dir,'media','music')]);
    const file=path.join(dir,'app-state.json'),state=JSON.parse(await readFile(file,'utf8'));
    Object.assign(state.media[0],{duration:30,folderId:'folder'});
    state.media.push({id:'music',ownerId:'ordinary',kind:'audio',name:'测试音轨.wav',duration:30,mimeType:'audio/wav',url:'/api/media/music',createdAt:''});
    state.mediaFolders=[{id:'folder',ownerId:'ordinary',name:'测试素材',createdAt:'',updatedAt:''}];
    await writeFile(file,JSON.stringify(state));
  }});
  t.after(()=>f.close());
  const cookie=await f.login(),{activeSessionId:sessionId}=await(await f.request(cookie,'/api/state')).json();
  const body={sessionId,folderId:'folder',audioId:'music',duration:30,resolution:1080,position:{x:0,y:0},deliveryProfile:'lightmao-30s-mv',prompt:'先蓝色再橙色。\n歌词 1.00-2.00 | 逐句校对'};
  assert.equal((await f.request(cookie,'/api/mv-recreations/template/quote',{...body,duration:29})).status,400);
  const produce=async (value:object,requestId:string)=>{
    const quoteResponse=await f.request(cookie,'/api/mv-recreations/template/quote',value);
    assert.equal(quoteResponse.status,200,await quoteResponse.clone().text());
    const {pricingHash}=await quoteResponse.json();
    const response=await f.request(cookie,'/api/mv-recreations/template',{...value,pricingHash,requestId});
    assert.equal(response.status,202,await response.clone().text());
    const {project,state}=await response.json();
    const firstJob=state.jobs.find((job:any)=>job.mvTask?.projectId===project.id);
    if ('reviewSteps' in value && value.reviewSteps) {
      assert.equal(firstJob.mvTask.phase,'plan');
      const planned=await waitForJob(f,cookie,firstJob.id);
      assert.equal(planned.job.artifactId,undefined);
      const plan=(await(await f.request(cookie,'/api/mv-recreations')).json()).projects.find((row:any)=>row.id===project.id);
      const review=(phase:string)=>f.request(cookie,'/api/mv-recreations/'+project.id+'/'+phase,{planHash:plan.planHash,requestId:requestId+'_'+phase});
      assert.equal((await review('render')).status,409,'export requires the preview');
      const previewResponse=await review('preview');
      assert.equal(previewResponse.status,202,await previewResponse.clone().text());
      const previewState=(await previewResponse.json()).state;
      const preview=await waitForVideo(f,cookie,sessionId,previewState.jobs.find((job:any)=>job.mvTask?.projectId===project.id&&job.mvTask.phase==='preview').id);
      assert.equal(preview.reviewPreview,true);
      assert.ok(Math.abs(preview.duration-20)<.12);
      assert.ok(!(await(await f.request(cookie,'/api/mv-recreations')).json()).projects.find((row:any)=>row.id===project.id).artifactId);
      const exportResponse=await review('render');
      assert.equal(exportResponse.status,202,await exportResponse.clone().text());
      const exportState=(await exportResponse.json()).state;
      const artifact=await waitForVideo(f,cookie,sessionId,exportState.jobs.find((job:any)=>job.mvTask?.projectId===project.id&&job.mvTask.phase==='render').id);
      const saved=(await(await f.request(cookie,'/api/mv-recreations')).json()).projects.find((row:any)=>row.id===project.id);
      const parts=Object.values(saved.nodeArtifacts);
      const snapshot=await(await f.request(cookie,'/api/state')).json();
      assert.ok(parts.length>0 && parts.every(id=>snapshot.artifacts.some((row:any)=>row.id===id&&row.productionOnly)));
      return {artifact,project:saved};
    }
    const artifact=await waitForVideo(f,cookie,sessionId,firstJob.id);
    const saved=(await(await f.request(cookie,'/api/mv-recreations')).json()).projects.find((row:any)=>row.id===project.id);
    return {artifact,project:saved};
  };
  const first=await produce({...body,reviewSteps:true},'lightmao_mv_test_01');
  const second=await produce({...body,revisionOf:first.project.id,prompt:body.prompt+'\n本次修复要求：先橙色再蓝色。'},'lightmao_mv_test_02');
  assert.deepEqual(second.project.plan.captions,[{start:1,end:2,text:'逐句校对',kind:'lyric'}]);
  assert.equal(first.project.plan.shots[0].start,0);
  assert.equal(second.project.plan.shots[0].start,16);
  assert.notEqual(first.artifact.id,second.artifact.id);
  assert.equal((await f.request(cookie,first.artifact.downloadUrl)).status,200);
  const file=path.join(f.directory,'revised.mp4'),frame=path.join(f.directory,'revised.png');
  await writeFile(file,Buffer.from(await (await f.request(cookie,second.artifact.url)).arrayBuffer()));
  const probe=await probeVideo(file);
  assert.equal(probe.hasAudio,true);
  assert.ok(Math.abs(probe.duration-30)<.12);
  await runFFmpeg(['-v','error','-y','-ss','0.5','-i',file,'-frames:v','1',frame]);
  const image=PNG.sync.read(await readFile(frame)),pixel=(image.width*400+400)*4;
  assert.equal(image.width,1920);
  assert.equal(image.height,1080);
  assert.ok(image.data[pixel]>image.data[pixel+2]+50);
  const {draft}=await(await f.request(cookie,'/api/artifacts/'+second.artifact.id+'/publication-draft')).json();
  assert.match(draft.checks.join(' '),/发布授权待确认/);
  const {note}=await(await f.request(cookie,'/api/artifacts/'+second.artifact.id+'/template-draft',{})).json();
  assert.match(note.text,/@轻喵30秒音乐MV/);
});
