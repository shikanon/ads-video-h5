import {resolveResearchMode} from './questionResearch';
import appGuide from '../apps/miniprogram/miniprogram/utils/app-guide.js';
import { mountLifecycleRoutes,detachArtifact,canvasPoint } from './lifecycleRoutes';
import {mountToolBatchRoutes,batchViews} from './toolBatchRoutes';
import {toolPrompt} from './toolPrompts';
import type {ToolBatch} from '../shared/toolBatches';
import type {CreativeNote} from '../shared/creativeNotes';
import {mountCreativeNotes,detachNoteMedia} from './creativeNoteRoutes';
import type {MvRecreation} from '../shared/mvRecreation';
import {estimateMvCredits,mvTemplatePriceHash} from './mvTemplate';
import {mountMvRecreation} from './mvRecreationRoutes';
import {planMv,renderMv} from './mvRecreation';
import {recognizeMvLyrics} from './mvLyrics';
import {createMediaPlayback} from './mediaPlayback';
import {mountMediaFolders} from './mediaFolders';
import type {MediaFolder} from '../shared/mediaFolders';
import {createChatSubmissions} from './chatSubmission';
import {createNotifications,disabledNotifications} from './wechatNotifications';
import {analyzeFilm,readFilmReport,filmDirectory,reusableShot,removeFilmData} from './filmAnalysis';
import {fileDigest} from './artifactIntegrity';
import { documentText, DOCX_MIME } from './chatDocuments';
import { readChatImage,chatImagePages } from './chatAttachments';
import { transparentImageReference } from './transparentImageReference';
import { stickerStyleFile } from './stickerStyles';
import { createStickerShares } from './stickerShares';
import {mountArtifactThumbnails} from './artifactThumbnails';
import {createVideoShares} from './videoShares';
import {accountCanvases,saveAccountCanvas,type CanvasProfile} from './workCanvases';
import {createWorkShareRewards} from './workShareRewards';
import type {FilmTask} from '../shared/film';
import {loadTaskDraft,saveTaskDraft} from './taskDrafts';
import {acquireFileLock,stateHash} from './durableState';
import {createTaskSpec,assertTaskRevision,priorTaskSpec} from './taskContract';
import {withTaskExecution,captureTaskEnvironment,currentTaskExecution} from './taskRuntime';
import {prepareStickerExecutionRetry} from './stickerRetry';
import express, { type ErrorRequestHandler, type Response } from 'express';
import { mountAccountAvatar } from './account-avatar';
import { reusableDraft, summarizeTitle } from './session-management';
import { createScheduledTasks, mountScheduledTasks } from './scheduled-tasks';
import { createJobQueue } from './jobQueue';
import multer from 'multer';
import { randomUUID, createHash } from 'node:crypto';
import {createJsonStateWriter} from './jsonStateWriter';
import { cp, copyFile, link, mkdir, readFile, rename, rm, writeFile,stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppSettings, AppState, Artifact, ChatMessage, Job, JobKind, MediaItem, Session } from '../src/types';
import { answerForSessionWithPi, createImagePromptWithPi, createMusicQueryWithPi, createNarrationWithPi, createPlanWithPi, detectImage, detectShots, probeAudio, probeVideo, renderPlan as renderBasePlan, runFFmpeg } from './core';
import { writePresetBgm } from './bgm';
import { download24bitAudio, downloadPixabayAudio, getPixabayTrackDetail, MusicSourceError, musicSearchLinks, pixabayAudioUrl, search24bitMusic, searchPixabayMusic } from './music';
import { getDefaultTextModelId, getModelConfig, getTextFallbackConfigs, getUnderstandingFallbackConfigs, listPublicModels } from './modelRegistry';
import { generateAudio, generateImage, ProviderError } from './providers';
import { mountAdminRoutes } from './adminRoutes';
import { createAdminAuth } from './adminAuth';
import { mountFrontendRoutes } from './frontendRoutes';
import { createAuth, userOf, type PublicUser } from './auth';
import { createOssStorage, type AssetCategory } from './ossStorage';
import { createEffectStore, type EffectValues } from './htmlEffects';
import { classify, shouldUpdatePlan, excludesBgm, narrativeRequest } from './intents';
import { createAudioUnderstanding } from './audioUnderstanding';
import { recheckAuthorizedSource } from './sourceAsrAuthorization';
import { reviewRender as reviewBaseRender } from './renderReview';
import { artifactReviewRequestedAt } from './reviewTime';
import { renderReviewSummary, reviewNeedsContentRepair } from './reviewResults';
import { withReviewAssets } from './reviewAssets';
import { recordVoiceRejection, reportsVoiceMismatch } from './audioQuality';
import { planHash, recoverPublishedPlan } from './renderTimeline';
import { runEditorialWorkflow } from './editorialWorkflow';
import { runNarrativeWorkflow, voiceReferenceAuthorized } from './narrativeWorkflow';
import { inspectScene, verifySceneQuotes } from './sceneUnderstanding';
import { mapLimited } from './taskPool';
import { MAX_CHAT_ATTACHMENTS, MAX_MEDIA_UPLOAD_BYTES } from '../src/uploadLimits';
import { uploadMediaType } from './nativeUpload';
import { updateReply, recordWorkflowReply } from './replies';
import { runLessonWorkflow } from './lessonWorkflow';
import { sessionSources } from './sourceSelection';
import { researchHotTopics } from './hotResearch';
import { wantsScheduleManagement } from './scheduleIntent';
import { jobDelay, JobCancelledError, throwIfJobCancelled, getJobTransportDiagnostics, jobErrorDiagnostics, withoutJobSignal } from './jobExecution';
import { beginJobAttempt, finishJobAttempt, jobFailureMessage, publicJob } from './jobAttempts';
import { executionFailure } from './executionErrors';
import { createExtensions } from './extensions';
import { mountExtensionRoutes } from './extensionRoutes';
import { withAgentRuntime } from './agentRuntime';
import { defaultAgentCapabilities } from '../shared/agentCapabilities';
import { createJobRunner, restoreInterruptedJobs } from './jobRunner';
import { createEvaluations, evaluationFileHash, evaluationImplementation, EvaluationError } from './evaluations';
import { taskTimeoutMs } from './evaluationTaskBudget';
import { privateEvaluationStorage, isEvaluationOwner } from './evaluationIsolation';
import { withModelSnapshot, snapshotModels, type ModelSnapshot } from './modelContext';
import { mountAvatarRoutes } from './avatarRoutes';
import { excludesAvatar, generateAuthorSprite, planAuthorAvatar, usesAvatar } from './avatarWorkflow';
import { createToolTrace } from './toolTrace';
import { isActiveJob } from '../src/jobStatus';
import { planCreationRoute } from './creativeRequest';
import { mountVoiceInputRoutes } from './voiceInput';
import { createCredits, CreditError } from './credits';
import { withCreditUsage } from './creditUsage';
import { mountCreditRoutes, mountCreditAdminRoutes } from './creditRoutes';
import { createReleaseEvaluations } from './releaseEvaluations';
import { loadApplicationState } from './stateLoading';
import { loadVideoTemplateCatalog, loadVideoTemplate, publicTemplate, templateSelection } from './videoTemplates';
import { runStyleVideo } from './styleVideo';
import { resolveTemplateRequest } from './templateRequest';
import { runTemplateWorkflow } from './templateWorkflow';
import { codeDefoldProject } from './defoldCoding';
import { createCreativePreviews } from './creativePreview';
import { defoldEnvironment } from './defoldRuntime';
import {pixelfxLibrary,findPixelEffects} from './pixelfx';
import { mountTemplateTestRoutes } from './templateTestRoutes';
import { wantsConversation } from './intents';
import { isReferenceVideoInquiry } from './assistantSkills';
import { mountStickerRoutes, mountStickerSamples } from './stickerRoutes';
import { defaultStickerTask, loadStickerPack } from './stickerPacks';
import { runStickerWorkflow } from './stickerWorkflow';
import { DAILY_AI_TEMPLATE_ID,dailyAiRequest } from './dailyAiTemplate';
import { createStickerStudio } from './stickerStudio';
import { getStickerReviewConfig } from './stickerQuality';
import { mountStickerStudioRoutes } from './stickerStudioRoutes';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = process.env.QINGJIAN_DATA_DIR ? path.resolve(process.env.QINGJIAN_DATA_DIR) : path.join(root, 'data');
// A data directory has one active backend writer; a second process cannot replay its queue.
await acquireFileLock(path.join(dataDir,'service-owner'));
const ossEnvFile = path.join(dataDir, 'oss.env');
if (existsSync(ossEnvFile)) process.loadEnvFile(ossEnvFile);
const resendEnvFile = path.join(dataDir, 'resend.env');
if (existsSync(resendEnvFile)) process.loadEnvFile(resendEnvFile);
const oss = privateEvaluationStorage(createOssStorage());
const mediaDir = path.join(dataDir, 'media');
const artifactDir = path.join(dataDir, 'artifacts');
const exportDir = path.join(dataDir, 'exports');
const tmpDir = path.join(dataDir, 'uploads');
const stickerStudio = createStickerStudio(dataDir);
const videoTemplates = await loadVideoTemplateCatalog();
const stateFile = path.join(dataDir, 'app-state.json');
const port = Number(process.env.PORT || 8787);
const publicBase = `/${(process.env.PUBLIC_BASE_PATH || '').replace(/^\/+|\/+$/g, '')}`.replace(/^\/$/, '');
const publicUrl = (url: string) => `${publicBase}${url}`;
const assetUrl = (ownerId: string, category: AssetCategory, id: string, fallback: string) => fallback.startsWith('/api/templates/') ? publicUrl(fallback) : oss?.publicUrl(ownerId, category, id) || publicUrl(fallback);
await Promise.all([mediaDir, artifactDir, exportDir, tmpDir].map((dir) => mkdir(dir, { recursive: true })));
const effects = createEffectStore(dataDir, oss);
await effects.init();
const audioUnderstanding = createAudioUnderstanding(dataDir);
const extensions = createExtensions(dataDir);
await extensions.load();

interface StoredState {
  mediaFolders?: MediaFolder[];
  mvRecreations?: MvRecreation[];
  creativeNotes?: CreativeNote[];
  toolBatches?: ToolBatch[];
  activeSessionId: string;
  sessions: Session[];
  media: MediaItem[];
  artifacts: Artifact[];
  jobs: Job[];
  settings: Omit<AppSettings, 'defaultModelId'>;
  artifactFiles: Record<string, string>;
  narrationBySession: Record<string, string>;
  bgmBySession: Record<string, string>;
  profiles: Record<string, { activeSessionId: string; settings: AppSettings } & CanvasProfile>;
}
const now = () => new Date().toISOString();
function newSession(modelId: string | null): Session {
  const timestamp = now();
  return { id: randomUUID(), title: '新会话', modelId, createdAt: timestamp, updatedAt: timestamp, messages: [], plan: null };
}
const firstSession = newSession(await getDefaultTextModelId());
const emptyState = (): StoredState => ({ activeSessionId: firstSession.id, sessions: [firstSession], media: [], artifacts: [], jobs: [], settings: { language: 'zh-CN', chatBackground: null }, artifactFiles: {}, narrationBySession: {}, bgmBySession: {}, profiles: {} });
let state: StoredState = await loadApplicationState(stateFile, emptyState);
function normalizePlanSummary(plan: NonNullable<Session['plan']>): NonNullable<Session['plan']> {
  const core = plan.summary.split(/[；;]/).filter((part) => !/(封面|cover|thumbnail|poster)/i.test(part)).join('；').replace(/[。.!！\s；;]+$/, '') || '已整理剪辑方案';
  const coverName = state.media.find((item) => item.id === plan.coverMediaId && item.kind === 'image')?.name;
  return { ...plan, summary: `${core}${coverName ? `；封面：${coverName}` : ''}。`.slice(0, 160) };
}
if (!Array.isArray(state.sessions) || !state.sessions.length) state.sessions = [firstSession];
state.narrationBySession ||= {};
state.bgmBySession ||= {};
state.profiles ||= {};
for (const session of state.sessions) if (session.plan) session.plan = normalizePlanSummary(session.plan);
// Published plans are immutable render evidence; display cleanup must not
// change their hashes when the service restarts.
for (const artifact of state.artifacts) if (artifact.plan) artifact.plan = recoverPublishedPlan(artifact.plan, artifact.planHash);
if (!state.sessions.some((session) => session.id === state.activeSessionId)) state.activeSessionId = state.sessions[0].id;
restoreInterruptedJobs(state.jobs, now());
const jobRunner = createJobRunner();
const evaluationJobModels = new Map<string, ModelSnapshot>();
const evaluationJobDeadlines = new Map<string, number>();
const persistState=createJsonStateWriter(stateFile,()=>state);
let afterStateSaved:(()=>Promise<void>)|undefined;
async function saveState(): Promise<void> { throwIfJobCancelled(); await persistState();await afterStateSaved?.(); }
await saveState();
const owned = (item: { ownerId?: string }, ownerId: string) => item.ownerId === ownerId;
const getSession = (id: string, ownerId?: string) => state.sessions.find((session) => session.id === id && (!ownerId || owned(session, ownerId)));
async function profileOf(user: PublicUser) {
  let profile = state.profiles[user.id];
  if (!profile) {
    const defaultModelId = await getDefaultTextModelId();
    profile = state.profiles[user.id];
    if (!profile) {
      const session = { ...newSession(defaultModelId), ownerId: user.id };
      state.sessions.unshift(session);
      profile = { activeSessionId: session.id, settings: { defaultModelId, language: 'zh-CN', chatBackground: null } };
      state.profiles[user.id] = profile;
      await saveState();
    }
  }
  return profile;
}
const shortName = (name: string) => path.basename(name).replace(/[\u0000-\u001f/\\]/g, '').slice(0, 120) || '素材';
const extFor = (mime: string) => mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : mime === 'image/png' ? 'png' : mime === 'audio/mpeg' ? 'mp3' : mime === 'audio/wav' || mime === 'audio/x-wav' ? 'wav' : mime === 'audio/ogg' ? 'ogg' : 'bin';

async function publicState(user:PublicUser):Promise<AppState>{const snapshot=await basePublicState(user);return{...snapshot,toolCanvases:accountCanvases(await profileOf(user),snapshot.sessions),artifacts:snapshot.artifacts.map(a=>({...a,...(a.kind==='video'&&!a.coverUrl?{coverUrl:publicUrl('/api/artifacts/'+a.id+'/thumbnail')}:{}),productionOnly:Boolean(a.productionOnly)||(state.mvRecreations||[]).some(p=>p.ownerId===user.id&&Object.values(p.nodeArtifacts||{}).includes(a.id))})),mediaFolders:(state.mediaFolders||[]).filter(f=>f.ownerId===user.id),media:snapshot.media.map(m=>m.kind==='video'?{...m,thumbnailUrl:publicUrl('/api/media/'+m.id+'/thumbnail')}:m),features:{...snapshot.features!,notifications:notifications.ready,filmAnalysis:true},notifications:notifications.list(user.id)};}
let stickerPublicHash:Promise<string>|undefined;
async function basePublicState(user: PublicUser): Promise<AppState> {
  const stickerEntry=videoTemplates.find(t=>t.workflow==='sticker-pack');
  const stickerHash=stickerEntry?await(stickerPublicHash??=loadVideoTemplate(stickerEntry).then(t=>t.skillHash)):undefined;
  const visibleJob=(job:Job)=>{const value=publicJob(job);if(job.stickerGenerationTask){if(value.template&&stickerHash)value.template={...value.template,skillHash:stickerHash};if(job.failure&&(/表情制作空间不足|参考图片.*解码/.test(job.failure.message)||job.failure.code==='STICKER_STORAGE_LOW'||JSON.stringify(job.failure).includes('InputImageSensitiveContentDetected')||job.failure.code==='STICKER_REFERENCE_UNSUITABLE'))value.error=jobFailureMessage(job.failure,job.stage);}return value;};
  const [models, profile, wallet] = await Promise.all([listPublicModels(), profileOf(user), credits.snapshot(user.id)]);
  const textConfig = await getModelConfig('text', getSession(profile.activeSessionId, user.id)?.modelId);
  return { account: user, creativeNoteLinks:(state.creativeNotes||[]).filter(n=>n.ownerId===user.id&&n.sessionId).map(n=>({id:n.id,sessionId:n.sessionId,title:n.title})), toolBatches:batchViews(state.toolBatches||[],state.jobs,state.sessions,user.id), features: { conversationModes: true, sessionManagement: true, schedules: true, accountAvatars: true, researchModes: true }, limits: { maxAttachments: MAX_CHAT_ATTACHMENTS }, templates: videoTemplates.map(publicTemplate), credits: wallet, activeSessionId: profile.activeSessionId, sessions: state.sessions.filter((item) => owned(item, user.id)), media: state.media.filter((item) => owned(item, user.id)).map((item) => ({ ...item, ...(item.kind === 'image' ? { thumbnailUrl: publicUrl('/api/media/' + item.id + '/thumbnail') } : {}), url: item.character ? publicUrl(item.url) : assetUrl(user.id, 'media', item.id, item.url), shots: item.shots?.map((shot, index) => ({ ...shot, thumbnailUrl: assetUrl(user.id, 'shots', `${item.id}-${index}`, shot.thumbnailUrl) })) })), artifacts: state.artifacts.filter((item) => owned(item, user.id)).map((item) => ({ ...item, url: item.kind==='game'?publicUrl(item.url):assetUrl(user.id, item.kind === 'video' ? 'exports' : 'artifacts', item.id, item.url), downloadUrl: publicUrl(item.downloadUrl), ...(item.projectUrl ? { projectUrl: publicUrl(item.projectUrl) } : {}), ...(item.coverUrl ? { coverUrl: item.kind==='game'?publicUrl(item.coverUrl):assetUrl(user.id, 'covers', item.id, item.coverUrl) } : {}) })), jobs: state.jobs.filter((item) => owned(item, user.id)).map(visibleJob), settings: profile.settings, models, mode: textConfig ? 'pi' : 'unconfigured' };
}

function addReply(session: Session, job: Job, text: string, artifactId?: string) {
  return updateReply(session, job, text, 'final', 'final', artifactId);
}
async function addArtifact(session: Session, job: Job, kind: Exclude<Artifact['kind'],'game'|'sticker-pack'>, name: string, bytes: Buffer|string, mimeType: string, text?: string, duration?: number, visibility?: 'render-part'|'review-preview'): Promise<Artifact> {
  throwIfJobCancelled();
  const id = randomUUID();
  const filename = `${id}.${kind==='video'?'mp4':extFor(mimeType)}`;
  const category=kind==='video'?'exports':'artifacts';
  const artifactPath = path.join(kind==='video'?exportDir:artifactDir, filename);
  const mediaId = randomUUID();
  const mediaPath = path.join(mediaDir, mediaId);
  try {
    const immutableLink=async(source:string,target:string)=>{try{await link(source,target);}catch(e){if(!['EXDEV','EPERM','EOPNOTSUPP'].includes((e as NodeJS.ErrnoException).code||''))throw e;await copyFile(source,target);}};
    if(typeof bytes==='string'){if(kind!=='video')throw Error('仅不可变视频节点可按文件发布。');await immutableLink(bytes,artifactPath);await immutableLink(artifactPath,mediaPath);}
    else{await writeFile(artifactPath, bytes, { mode: 0o600 });await copyFile(artifactPath, mediaPath);}
    await oss?.put(session.ownerId!, category, id, artifactPath, mimeType);
    await oss?.put(session.ownerId!, 'media', mediaId, mediaPath, mimeType);
    throwIfJobCancelled();
  } catch (error) {
    await Promise.all([rm(artifactPath, { force: true }), rm(mediaPath, { force: true })]);
    if (oss) await Promise.allSettled([oss.remove(session.ownerId!, category, id), oss.remove(session.ownerId!, 'media', mediaId)]);
    throw error;
  }
  const version = state.artifacts.filter((item) => item.sessionId === session.id && item.kind === kind).length + 1;
  const artifact: Artifact = { id, ownerId: session.ownerId, sessionId: session.id, messageId: job.messageId, kind, name, url: `/api/artifacts/${id}`, downloadUrl: `/api/download/${id}`, createdAt: now(), version, ...(text ? { text } : {}), ...(duration ? { duration } : {}) };
  artifact.sizeBytes=typeof bytes==='string'?(await stat(bytes)).size:bytes.length;
  if(visibility==='render-part')artifact.productionOnly=true;
  if(visibility==='review-preview')artifact.reviewPreview=true;
  state.artifacts.push(artifact); state.artifactFiles[id] = filename;
  artifact.mediaId = mediaId;
  state.media.push({ id: mediaId, ownerId: session.ownerId, name, mimeType, kind, sizeBytes:artifact.sizeBytes,...(duration ? { duration } : {}), url: `/api/media/${mediaId}`, createdAt: now(), origin: 'generated', ...(visibility?{libraryCollection:'production'}:{}) });
  return artifact;
}
async function performJob(job: Job): Promise<void> {
  const session = getSession(job.sessionId);
  const message = session?.messages.find((item) => item.id === job.messageId);
  if (!session || !message || session.ownerId !== job.ownerId) throw new Error('会话或消息已不存在，无法处理此任务。');
  const media = state.media.filter((item) => item.ownerId === job.ownerId);
  const dailyTemplateEntry=job.template?.id===DAILY_AI_TEMPLATE_ID?videoTemplates.find(t=>t.id===DAILY_AI_TEMPLATE_ID):undefined;
  const dailyTemplate=dailyTemplateEntry?await loadVideoTemplate(dailyTemplateEntry):undefined;
  if(dailyTemplate&&dailyTemplate.skillHash!==job.template?.skillHash)throw new Error('模板内容已变化，请重新选择模板后提交。');
  const recentTopics=dailyTemplate?state.artifacts.filter(a=>owned(a,job.ownerId!)&&a.kind==='video'&&Date.parse(a.createdAt)>=Date.parse(message.createdAt)-14*86400000).flatMap(a=>a.plan?.lesson?.title?[a.plan.lesson.title]:[]):[];
  const prompt = dailyTemplate?dailyAiRequest(message.text,dailyTemplate.context,recentTopics):message.text;
  if(session.plan&&reportsVoiceMismatch(prompt)){recordVoiceRejection(session.plan,media,prompt);await saveState();}
  const history = session.messages.filter((item) => item.createdAt <= message.createdAt);
  const attached = (message.attachmentIds || []).map((id) => media.find((item) => item.id === id)).filter((item): item is MediaItem => Boolean(item));
  const sourceProgress = new Map<string, number>();
  const updateSourceProgress = (sourceId: string, value: number) => {
    sourceProgress.set(sourceId,value);
    const source=media.find(m=>m.id===sourceId);
    updateReply(session,job,value>=100?`「${source?.name||'素材'}」的音频分析已完成。`:`正在听取「${source?.name||'素材'}」，整理原话与时间码。`,'commentary',`audio-${sourceId}`);
    if(job.kind === 'understanding') {
      const items=selectedSources().filter((m)=>['audio','video'].includes(m.kind));
      job.progress=Math.round(items.reduce((sum,m)=>sum+(sourceProgress.get(m.id)??(m.analysis?100:0)),0)/Math.max(1,items.length));
      job.stage=`理解原声 · ${items.filter((m)=>(sourceProgress.get(m.id)||0)>=100||m.analysis).length}/${items.length} 段已完成`;
    } else job.progress=Math.max(job.progress||0,Math.min(35,5+Math.round(value*.25)));
  };
  const analyzeAudio = async (sourceId: string) => {
    const item = media.find((m) => m.id === sourceId && ['audio','video'].includes(m.kind));
    if (!item) throw new Error('音频理解素材不存在或无权限。');
    const file = path.join(mediaDir, item.id);
    await oss?.ensure(job.ownerId!, 'media', item.id, file);
    item.analysis = await audioUnderstanding.analyze(item, file, async (value) => { updateSourceProgress(item.id,value); await saveState(); });
    updateSourceProgress(item.id,100);
    item.hasAudio = item.analysis.status !== 'no-audio'; await saveState(); return item.analysis;
  };
  const recheckSource = async (sourceId:string,reason:Parameters<typeof recheckAuthorizedSource>[0]['reason']) => {
    throwIfJobCancelled();
    const source=media.find(item=>item.id===sourceId&&item.ownerId===job.ownerId&&['audio','video'].includes(item.kind));
    if(!job.ownerId||!source||!state.media.includes(source))throw new Error('原声复听素材不存在或无权限。');
    const file=path.join(mediaDir,source.id);
    await oss?.ensure(job.ownerId,'media',source.id,file);
    const checked=await recheckAuthorizedSource({ownerId:job.ownerId,sourceId,media:()=>state.media,file,reason,
      recheck:(item,input,why)=>audioUnderstanding.recheck(item,input,why,async value=>{updateSourceProgress(item.id,value);await saveState();})});
    throwIfJobCancelled();if(checked.item!==source||!state.media.includes(source))throw new Error('原声复听期间素材记录已变化，不能采用旧记录。');
    checked.assertCurrent();
    checked.item.analysis=checked.analysis;checked.item.hasAudio=true;
    updateSourceProgress(checked.item.id,100);await saveState();return checked.analysis;
  };
  const selectedSources = () => sessionSources(prompt,media,attached,session.plan,history);
  const workflowProgress = async (events:NonNullable<Job['workflow']>) => {
    throwIfJobCancelled();
    job.workflow=structuredClone([...(job.workflow||[]).filter(e=>!events.some(v=>v.callId&&v.callId===e.callId)),...events]);recordWorkflowReply(session,job,events);
    job.stage=[...events].reverse().find(e=>e.status==='running')?.stage||events.at(-1)?.stage;
    job.progress=Math.max(job.progress||0,Math.min(88,10+events.filter(e=>e.status==='succeeded').length*2));await saveState();
  };
  const basicProgress = workflowProgress;
  if(job.mvTask){
    const task=job.mvTask,p=(state.mvRecreations||[]).find(p=>p.ownerId===job.ownerId&&p.id===task.projectId);if(!p)throw Error('MV复刻项目不存在。');
    const revisionSource=p.revisionOf?(state.mvRecreations||[]).find(row=>row.ownerId===p.ownerId&&row.sessionId===p.sessionId&&row.id===p.revisionOf):undefined;
    if(!['plan','produce'].includes(task.phase)&&task.planHash!==p.planHash)throw Error('本次任务的分镜已经改变，请从当前分镜重新提交。');
    await currentTaskExecution()?.observeDependency('mv-project',{referenceId:p.referenceId,audioId:p.audioId,sourceIds:p.sourceIds,instructions:p.instructions,duration:p.duration,...(task.phase!=='plan'?{planHash:p.planHash}:{})});
    const directory=path.join(dataDir,'mv-recreations',p.id),file=async(id:string)=>{if(!state.media.some(m=>m.id===id&&m.ownerId===job.ownerId))throw Error('原素材已删除或无权使用。');const target=path.join(mediaDir,id);await oss?.ensure(job.ownerId!,'media',id,target);return target;},progress=async(s:string)=>{throwIfJobCancelled();job.stage=s;updateReply(session,job,s,'commentary','mv-progress');await saveState();};
    if(task.phase==='produce'&&!p.editSkill)throw Error('请从视频模板选择剪辑方式。');
    if(task.phase==='plan'||(task.phase==='produce'&&!p.plan)){
       const revisionPlan=revisionSource?.plan;
       if(p.revisionOf&&!revisionPlan)throw Error('原素材 MV 的分镜已不可用，无法继续返修。');
       const vision=await getModelConfig('understanding'),text=await getModelConfig('text',job.textModel?.id||session.modelId);
       if(!vision||!text)throw Error('请先配置画面与音频理解模型、文本模型。');
       await planMv({project:p,revisionPlan,media,file,directory,vision,text,save:saveState,progress});
    }
    if(task.phase==='produce'){
     if(!p.planHash)throw Error('MV分镜尚未保存。');p.approvedHash=p.planHash;task.planHash=p.planHash;await saveState();
    }
    if(task.phase==='plan'){addReply(session,job,'分镜已准备好。请确认后制作样片。');}
    else if(task.phase==='lyrics'){const config=await getModelConfig('understanding');if(!config)throw Error('请先配置音频理解模型。');await recognizeMvLyrics({project:p,file:await file(p.audioId),directory,config,save:saveState,progress});addReply(session,job,'已保存歌词识别草稿。请打开MV项目试听、校对歌词和时间后采用；尚未替换已确认分镜或宣称歌词正确。');}
    else{const existing=task.phase==='preview'?p.previewArtifactId:p.artifactId;if(existing&&state.artifacts.some(a=>a.id===existing&&a.ownerId===job.ownerId)){job.artifactId=existing;addReply(session,job,'已复用本版分镜的成片。',existing);return;}
      const result=await renderMv({project:p,media,file,directory,preview:task.phase==='preview',progress,onNode:async(index,file,duration)=>{p.nodeArtifacts||={};const key=String(index),old=p.nodeArtifacts[key];if(old&&state.artifacts.some(a=>a.id===old&&a.ownerId===job.ownerId))return;throwIfJobCancelled();currentTaskExecution()?.guard();const a=await addArtifact(session,job,'video',p.name+' · 节点'+(index+1)+'（无声）',p.plan?.referenceEdit?file:await readFile(file),'video/mp4',undefined,duration,'render-part');p.nodeArtifacts[key]=a.id;await saveState();}});throwIfJobCancelled();currentTaskExecution()?.guard();const artifact=await addArtifact(session,job,'video',p.name+(task.phase==='preview'?' · 20秒样片':p.editSkill?' · 成片':' · 复刻成片'),p.plan?.referenceEdit?result.file:await readFile(result.file),'video/mp4',undefined,result.receipt.duration,task.phase==='preview'?'review-preview':undefined);job.artifactId=artifact.id;if(task.phase==='preview')p.previewArtifactId=artifact.id;else p.artifactId=artifact.id;p.updatedAt=now();
      await saveState();
      let change='';
      if(revisionSource?.plan&&p.plan){
        const shotKey=(shot:typeof p.plan.shots[number]|undefined)=>shot&&[shot.sourceId,shot.start,shot.duration,shot.transition].join('|');
        const changed=p.plan.shots.filter((shot,i)=>shotKey(shot)!==shotKey(revisionSource.plan!.shots[i])).length;
        if(changed||p.plan.shots.length!==revisionSource.plan.shots.length)change='本版镜头表有调整，涉及新版 '+changed+' 个镜头。';
        if(JSON.stringify(p.plan.captions)!==JSON.stringify(revisionSource.plan.captions))change+='字幕也有更新。';
      }
      const limitations=p.editSkill&&p.plan?.limitations.length?p.plan.limitations.filter(text=>text.trim()).slice(0,2).map(text=>text.slice(0,240)).join('\n'):'';
      const delivery=task.phase==='preview'?'样片已准备好。请预览剪辑、配乐和字幕。':p.editSkill
        ? (p.revisionOf?'已导出新版 MV，原版仍可预览。':'已导出音乐 MV。')+change+'时长、音轨和全片解码检查通过。'+(limitations?'\n'+limitations+'\n':'')+'请预览确认动作、节奏和字幕。可以接着说「修复刚才的视频」「把刚才的视频存成模板」或「准备发布刚才的视频」。'
        : '原素材MV已实际渲染，时长、音轨和全片解码检查通过。视觉与节奏仍需你验收；没有生成新角色。';
      addReply(session,job,delivery,artifact.id);
    }return;
  }
  if(job.filmTask){
    const task=job.filmTask,source=media.find(m=>m.id===task.sourceId&&m.kind==='video');
    if(!source||!Number.isFinite(source.duration)||!source.duration)throw Error('原片不存在或没有有效时长。');
    const assertSource=()=>{if(!state.media.includes(source)||source.ownerId!==job.ownerId)throw Error('原片已变化或删除。');};
    const input=path.join(mediaDir,source.id);await oss?.ensure(job.ownerId!,'media',source.id,input);assertSource();
    if(task.action==='analyze'){
      const config=await getModelConfig('understanding');if(!config)throw Error('画面理解模型尚未配置。');
      if(!source.analysis&&source.hasAudio!==false)await analyzeAudio(source.id);
      const report=await analyzeFilm({root:path.join(dataDir,'film-analysis'),source,file:input,config,assertCurrent:assertSource,publish:async report=>{
        assertSource();source.filmAnalysis={id:report.id,sourceHash:report.sourceHash,status:report.status,shotCount:report.shots.length,completed:report.shots.filter(s=>s.status==='ready').length,updatedAt:report.updatedAt};
        job.progress=10+Math.round(source.filmAnalysis.completed/Math.max(1,report.shots.length)*80);job.stage='拉片分析 '+source.filmAnalysis.completed+'/'+report.shots.length;await saveState();
      }});
      addReply(session,job,'已完成 '+report.shots.length+' 个自动检测镜头的拉片分析。可在素材库的拉片工作台查看场景、人物描述、景别和复用建议，选择有用的镜头归档。自动分析和人物临时标签仍需复核。');
    }else{
      const report=await readFilmReport(path.join(dataDir,'film-analysis'),source);if(!report)throw Error('请先完成原片拉片分析。');
      if(report.id!==task.reportId)throw Error('拉片记录已更新，请重新选择镜头后归档。');
      if(!/^[a-f0-9-]{36}$/.test(task.targetId))throw Error('归档目标标识无效。');
      const shot=reusableShot(report,source,task.shotId);if(await fileDigest(input)!==report.sourceHash)throw Error('原片内容已变化，请重新拉片后归档。');
      const existing=state.media.find(m=>m.ownerId===job.ownerId&&m.archive?.sourceHash===report.sourceHash&&m.archive.start===shot.start&&m.archive.end===shot.end);
      if(existing){addReply(session,job,'这个原片镜头已归档为「'+existing.name+'」，可在镜头归档中复用。');return;}
      const temp=path.join(mediaDir,task.targetId+'.pending.mp4'),target=path.join(mediaDir,task.targetId);
      try{
        await runFFmpeg(['-v','error','-y','-ss',String(shot.start),'-i',input,'-t',String(shot.end-shot.start),'-map','0:v:0','-map','0:a?','-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',temp],120000);
        const duration=await probeVideo(temp);if(Math.abs(duration.duration-(shot.end-shot.start))>.35)throw Error('归档片段时长未通过检查。');
        throwIfJobCancelled();currentTaskExecution()?.guard();assertSource();if(await fileDigest(input)!==report.sourceHash)throw Error('原片在归档期间发生变化。');
        await rename(temp,target);await oss?.put(job.ownerId!,'media',task.targetId,target,'video/mp4');throwIfJobCancelled();assertSource();
        state.media.push({id:task.targetId,ownerId:job.ownerId,name:task.name||source.name.replace(/\.[^.]+$/,'')+' · 镜头'+(shot.index+1),kind:'video',mimeType:'video/mp4',duration:duration.duration,hasAudio:duration.hasAudio,url:'/api/media/'+task.targetId,origin:'imported',createdAt:now(),archive:{sourceId:source.id,sourceHash:report.sourceHash,reportId:report.id,shotId:shot.id,start:shot.start,end:shot.end,tags:task.tags||shot.tags||[]}});
        await saveState();addReply(session,job,'已把原片 '+shot.start+'–'+shot.end+' 秒归档为独立镜头，可在素材库“镜头归档”中选择并用于创作。');
      }finally{await rm(temp,{force:true});}
    }
    return;
  }
  if (job.interaction === 'chat' || job.interaction === 'explore') {
    const config = await getModelConfig('text', job.textModel?.id || session.modelId);
    if (!config) throw new Error('文本模型尚未配置。');
    const instruction = job.interaction === 'explore'
      ? '你是轻喵的工作伙伴。帮助用户思考想实现什么产出：结合上下文逐步澄清目标、受众、交付形式、素材和约束。每轮最多问两个关键问题；信息足够时给出简洁工作简报和下一步建议。此阶段只讨论和写文字，不执行生成视频、图片、音频或发布。用户可点“开始创作”再执行。'
      : '你是轻喵，友善自然地交流。故事、角色扮演、续写、整理文档和写作都可在对话区直接完成。用户已给设定并要求开始时，直接写出正文，不只承诺“我开始写”，不反复索要已经给出的设定。括号中的动作与沉默要结合当前剧情接续。用户明确要制作时优先说明如何在当前小程序对话用 @ 选择技能并逐项确认，工作台用于管理项目与画布。';
    const selected=sessionSources(prompt,media,attached,session.plan,history);
    for(const item of selected.filter(m=>m.kind==='image')) {
      const source=path.join(mediaDir,item.id);await oss?.ensure(job.ownerId!,'media',item.id,source);const hash=await fileDigest(source);
      if(item.visualText?.sourceHash===hash)continue;
      const vision=await getModelConfig('understanding');if(!vision)throw Error('图片阅读模型尚未配置，请联系管理员。');
      const bytes=await chatImagePages(source,path.join(tmpDir,'chat-image-'+item.id)),execution=currentTaskExecution();
      const read=()=>readChatImage(bytes,'image/jpeg',vision,basicProgress);
      const text=execution?await execution.external('read_chat_image',{sourceHash:hash,modelId:vision.modelId},read,[vision.apiKey]):await read();
      item.visualText={sourceHash:hash,text,modelId:vision.modelId};await saveState();
    }
    let navigationId:string|undefined;
    const questionAboutMini=isReferenceVideoInquiry(prompt)||/小程序|截图|按钮|入口|工作台|轻喵设置|素材库|头像|昵称|定时任务|积分|签到|语音授权|素材文件夹|镜头归档|成片|在哪|哪里|(?:怎么|如何)(?:导入|上传|进|打开|使用|操作|授权|改名字)/u.test(prompt) ||
      (selected.some(item=>item.kind==='image') && /这张|这是什么|这个|哪里|界面|页面|图里|怎么/u.test(prompt));
    const readUi=questionAboutMini && (!job.researchMode||job.researchMode==='auto');
    const reply=await answerForSessionWithPi({ prompt, instruction, researchMode:readUi?'off':job.researchMode, navigation:questionAboutMini ? {entries:appGuide,suggest:id=>{navigationId=id;}} : undefined, onResearch:async evidence=>{ throwIfJobCancelled(); const folder=path.join(dataDir,'question-research',job.id);await mkdir(folder,{recursive:true,mode:0o700});const temporary=path.join(folder,randomUUID()+'.tmp');await writeFile(temporary,JSON.stringify(evidence),{mode:0o600});await rename(temporary,path.join(folder,'snapshot.json')); }, config, media, history, plan: session.plan, attached, progress: basicProgress, onSection: async (id, text) => { updateReply(session, job, text, 'commentary', id); await saveState(); } });
    const message=addReply(session,job,reply);
    if(navigationId)message.navigationId=navigationId;
    else delete message.navigationId;
    return;
  }

  if (job.template && !dailyTemplate) {
    const entry = videoTemplates.find(t=>t.id===job.template!.id);
    const template = entry && await loadVideoTemplate(entry);
    if (!template || template.skillHash!==job.template.skillHash&&!job.stickerGenerationTask) throw new Error('模板规则已变化，请重新发送制作要求以使用当前版本。');
    if(template.workflow==='sticker-pack') {
      if(job.stickerGenerationTask) {
        const generation=job.stickerGenerationTask,project=await stickerStudio.load(job.ownerId!,generation.projectId);
        const source=media.find(item=>item.id===project.recipe.referenceMediaId&&item.ownerId===job.ownerId&&item.kind==='image');
        if(!source)throw Error('角色参考图不存在或无权限，请重新上传。');
        const config=await getModelConfig('image');if(!config)throw Error('图片模型尚未配置。');
        const file=path.join(mediaDir,source.id);await oss?.ensure(job.ownerId!,'media',source.id,file);
        const output=await stickerStudio.generate(job.ownerId!,generation,{bytes:await readFile(file),mimeType:source.mimeType},config,workflowProgress);
        if(output.styles){addReply(session,job,'两款画风已准备好。你想选择哪一种？');return;}
        if(output.samples) { addReply(session,job,'3 个动作样张已准备好。确认后，我会按这一版生成整套表情。');return; }
      }
      if(!job.stickerTask) {
        addReply(session,job,'请打开「工具 → 轻喵表情包画风」，上传清晰角色图。我会先生成两种候选画风让你点选，选定后再制作3个样张；你确认样张后才继续整套。已有项目可在表情工坊继续。');
        return;
      }
      const customPack=await stickerStudio.pack(job.ownerId!,job.stickerTask.packId);
      const made=await runStickerWorkflow({...customPack,task:job.stickerTask,directory:path.join(dataDir,'sticker-projects',job.id,job.attemptId||randomUUID()),progress:workflowProgress,
        renderProgress:async(frames,total)=>{job.progress=30+Math.round(frames/total*60);job.stage=(job.stickerTask?.dialogue?'渲染气泡短剧':'渲染表情分享视频')+' · '+Math.round(frames/total*100)+'%';await saveState();}});
      const reusedPack=customPack&&made.rendered&&!made.task.dialogue?state.artifacts.find(item=>item.ownerId===job.ownerId&&item.sessionId===session.id&&item.kind==='sticker-pack'&&item.sticker?.packId===made.pack.id&&item.sticker.sourceHash===made.sourceHash):undefined;
      const packId=reusedPack?.id||randomUUID(),videoId=made.rendered?randomUUID():undefined;
      const delivery={mode:made.pack.mode||'dynamic' as const,packId:made.pack.id,packVersion:made.pack.version,sourceHash:made.sourceHash,count:made.pack.items.length,sceneIds:made.task.sceneIds,videoId,task:made.task};
      const packFile=packId+'.zip',destinations:string[]=[];
      const uploads:Array<{category:AssetCategory;id:string;file:string;mime:string}>=[];
      try {
        if(!reusedPack){
          const archive=path.join(artifactDir,packFile);destinations.push(archive);
          await copyFile(made.archive,archive);uploads.push({category:'artifacts',id:packId,file:archive,mime:'application/zip'});
          if(customPack){const cover=path.join(exportDir,`${packId}-cover.png`);destinations.push(cover);await copyFile(path.join(customPack.assetsRoot,'poster.png'),cover);uploads.push({category:'covers',id:packId,file:cover,mime:'image/png'});}
        }
        if(made.rendered&&videoId) {
          for(const [source,file,category,key,mime] of [
            [made.rendered.file,`${videoId}.mp4`,'exports',videoId,'video/mp4'],
            [made.rendered.cover,`${videoId}-cover.png`,'covers',videoId,'image/png'],
            [made.rendered.archive,`${videoId}-project.zip`,'artifacts',`${videoId}-project`,'application/zip'],
          ]) {
            const target=path.join(exportDir,file);destinations.push(target);await copyFile(source,target);
            uploads.push({category:category as AssetCategory,id:key,file:target,mime});
          }
          const report=path.join(exportDir,`${videoId}-template.json`);destinations.push(report);await writeFile(report,JSON.stringify(made.verification,null,2));
        }
        for(const upload of uploads)await oss?.put(job.ownerId!,upload.category,upload.id,upload.file,upload.mime);
        throwIfJobCancelled();currentTaskExecution()?.guard();
      } catch(error) {
        await Promise.all(destinations.map(file=>rm(file,{force:true})));
        if(oss)await Promise.allSettled(uploads.map(upload=>oss.remove(job.ownerId!,upload.category,upload.id)));
        throw error;
      }
      const packArtifact:Artifact={id:packId,ownerId:job.ownerId,sessionId:session.id,messageId:job.messageId,kind:'sticker-pack',name:made.pack.name+(made.pack.mode==='static'?'-静态表情套装.zip':'-动态表情套装.zip'),url:`/api/artifacts/${packId}`,downloadUrl:`/api/download/${packId}`,coverUrl:customPack?`/api/artifacts/${packId}/cover`:'/api/templates/qingmao-stickers/sample/poster',...(customPack?{coverMimeType:'image/png'}:{}),createdAt:now(),version:state.artifacts.filter(a=>a.sessionId===session.id&&a.kind==='sticker-pack').length+1,sticker:delivery};
      if(!reusedPack){state.artifacts.push(packArtifact);state.artifactFiles[packId]=packFile;}
      else if(reusedPack.sticker)reusedPack.sticker.videoId=videoId;
      if(made.rendered&&videoId){
        const {width,height,duration}=made.rendered.verification;
        state.artifacts.push({id:videoId,ownerId:job.ownerId,sessionId:session.id,messageId:job.messageId,kind:'video',name:made.task.title+'.mp4',url:`/api/artifacts/${videoId}`,downloadUrl:`/api/download/${videoId}`,projectUrl:`/api/artifacts/${videoId}/project`,coverUrl:`/api/artifacts/${videoId}/cover`,coverMimeType:'image/png',createdAt:now(),version:state.artifacts.filter(a=>a.sessionId===session.id&&a.kind==='video').length+1,duration,hasNarration:false,hasBgm:made.task.bgm,sticker:{...delivery,packArtifactId:packId,width,height},template:{...job.template,panels:0,technicalPassed:true,userAccepted:false,boundary:made.task.dialogue?'复用轻喵表情素材的双角色气泡短剧。':'复用已确认的'+(made.pack.mode==='static'?'静态':'动态')+'表情素材，1080×1440分享视频。',basis:[],animationMode:'code',sourceHash:made.sourceHash},workflow:structuredClone(job.workflow)});
      }
      if(made.task.dialogue) {
        addReply(session,job,'气泡短剧《'+made.task.title+'》已导出 '+made.rendered!.verification.duration+' 秒横版 MP4，封面和可编辑工程已保存。技术检查已通过。请预览核对两人的动作和台词；要调整就说「修复刚才的视频」，也可以发送「把刚才的视频存成模板」或「准备发布刚才的视频」。',videoId);
      } else if(reusedPack&&videoId) {
        addReply(session,job,'分享视频已导出。你可以预览成片，表情套装仍在「资源 → 产物」。',videoId);
      } else if(job.stickerGenerationTask?.phase==='batch'&&made.pack.mode==='dynamic'&&!videoId) {
        addReply(session,job,'整套动态表情已保存到「资源 → 产物」。要用这套表情制作分享视频吗？',packId);
      } else {
        const reply=`已保存24套${made.pack.mode==='static'?'静态':'动态'}表情及专辑配套素材${videoId?'，并使用同一批表情素材制作《'+made.task.title+'》：24秒，1080×1440'+(made.task.bgm?'，带音乐':'，无配乐')+'。视频、封面和可编辑工程已保存，技术检查通过，待你审阅。':'。可在资源中预览表情或下载套装，之后继续制作分享视频。'}`;
        addReply(session,job,reply,packId);if(videoId)addReply(session,job,reply,videoId);
      }
      job.artifactId=videoId||packId;await saveState();return;
    }
    const config=await getModelConfig('text',session.modelId);
    if(!config)throw new Error('文本模型尚未配置，请在管理后台设置后重试。');
    if(wantsConversation(prompt)){
      const reply=await answerForSessionWithPi({prompt:prompt+'\n所选模板规则：\n'+template.context,config,media,history,plan:session.plan,attached,progress:workflowProgress});
      addReply(session,job,reply);return;
    }
    const savedDraft=job.taskSpec?await loadTaskDraft(dataDir,job.taskSpec):undefined;
    const legacyDraft=!savedDraft&&/^(?:请|帮我)?\s*(?:修改|调整|改成|改为|重新|生成成片|导出)/.test(prompt);
    if(template.workflow==='defold-game'){
      const made=await codeDefoldProject({template,prompt,config,directory:path.join(dataDir,'game-projects',job.id,job.attemptId||randomUUID()),effectsCacheDirectory:path.join(dataDir,'effect-cache','pixelfx'),previous:(savedDraft&&'kind' in savedDraft?savedDraft:legacyDraft&&session.templateId===template.id?session.creativeDraft:undefined),progress:workflowProgress});
      const id=randomUUID(),folder=path.join(exportDir,`${id}-game`);
      try{await cp(made.build.directory,folder,{recursive:true});await Promise.all([copyFile(made.archive,path.join(exportDir,`${id}-project.zip`)),copyFile(made.cover,path.join(exportDir,`${id}-cover.jpg`)),writeFile(path.join(exportDir,`${id}-template.json`),JSON.stringify({config:made.draft,verification:made.verification},null,2))]);throwIfJobCancelled();}
      catch(error){await Promise.all([rm(folder,{recursive:true,force:true}),...['project.zip','cover.jpg','template.json'].map(ext=>rm(path.join(exportDir,`${id}-${ext}`),{force:true}))]);throw error;}
      if(job.taskSpec)await saveTaskDraft(dataDir,job.taskSpec,made.draft,()=>currentTaskExecution()?.guard());
      if(session.taskSpec?.id===job.taskSpec?.id){session.templateId=template.id;session.creativeDraft=made.draft;}
      const artifact:Artifact={id,ownerId:job.ownerId,sessionId:session.id,messageId:job.messageId,kind:'game',name:made.draft.title+'.zip',url:`/api/artifacts/${id}/play`,downloadUrl:`/api/artifacts/${id}/project`,projectUrl:`/api/artifacts/${id}/project`,coverUrl:`/api/artifacts/${id}/cover`,coverMimeType:'image/jpeg',createdAt:now(),version:state.artifacts.filter(a=>a.sessionId===session.id&&a.kind==='game').length+1,creative:{engine:'defold',sourceHash:made.verification.sourceHash,artifactHash:made.build.artifactHash,technicalPassed:true,modelSelfChecked:true,userAccepted:false},workflow:structuredClone(job.workflow)};
      currentTaskExecution()?.guard();state.artifacts.push(artifact);job.artifactId=id;addReply(session,job,`已用Defold完成《${made.draft.title}》：游戏与动画节点已实际编译为HTML5，输入和重启试玩及模型自检通过。可直接试玩或下载源码工程，待你审阅玩法和画面。`,id);await saveState();return;
    }
    const directory = path.join(dataDir, 'template-projects', job.id, job.attemptId || randomUUID());
    const renderProgress = async (frames: number, total: number) => {
      job.progress = Math.max(job.progress || 0, 35 + Math.round(frames / total * 50));
      job.stage = `渲染模板视频 · ${Math.round(frames / total * 100)}%`;
      await saveState();
    };
    updateReply(session, job, `已使用「${template.name}」，${template.style ? '正在读取样片并设计分镜。' : '正在核对资料并设计同屏对照动画。'}`, 'commentary', 'template-start');
    await saveState();
    const common = { template, prompt, config, directory, progress: workflowProgress, renderProgress };
    const result = template.style
      ? await runStyleVideo({ ...common, previous: savedDraft && 'style' in savedDraft ? savedDraft : undefined })
      : await runTemplateWorkflow({ ...common, history, previous: savedDraft && 'panels' in savedDraft
        ? savedDraft : legacyDraft && session.templateId === template.id ? session.templateDraft : undefined });
    const { draft } = result;
    const science = 'panels' in draft ? draft : undefined;
    const panels = science?.panels.length ?? 0;
    const references = 'references' in result ? result.references : [];
    if (job.taskSpec) await saveTaskDraft(dataDir, job.taskSpec, draft, () => currentTaskExecution()?.guard());
    if (science && session.taskSpec?.id === job.taskSpec?.id) {
      session.templateId = template.id;
      session.templateDraft = science;
    }
    if (!result.rendered) {
      const scenes = 'style' in draft ? draft.beats.map(beat => beat.title) : draft.panels.map(panel => panel.name + '：' + panel.difference);
      addReply(session, job, `「${template.name}」方案已保存：${draft.title}，${draft.duration}秒。\n${scenes.map((scene, i) => `${i + 1}. ${scene}`).join('\n')}\n再次选择该模板并发送“生成成片”即可继续制作。`);
      await saveState();
      return;
    }
    const rendered=result.rendered,id=randomUUID(),mediaId=randomUUID();
    const destinations=[path.join(exportDir,`${id}.mp4`),path.join(mediaDir,mediaId),path.join(exportDir,`${id}-cover.png`),path.join(exportDir,`${id}-project.zip`),path.join(exportDir,`${id}-template.json`)];
    try{
      await Promise.all([copyFile(rendered.file,destinations[0]),copyFile(rendered.file,destinations[1]),copyFile(rendered.cover,destinations[2]),copyFile(rendered.archive,destinations[3]),writeFile(destinations[4],JSON.stringify({config:result.draft,references,verification:rendered.verification},null,2),{mode:0o600})]);
      await Promise.all([oss?.put(job.ownerId!,'exports',id,destinations[0],'video/mp4'),oss?.put(job.ownerId!,'media',mediaId,destinations[1],'video/mp4'),oss?.put(job.ownerId!,'covers',id,destinations[2],'image/png'),oss?.put(job.ownerId!,'artifacts',`${id}-project`,destinations[3],'application/zip'),oss?.put(job.ownerId!,'artifacts',`${id}-template`,destinations[4],'application/json')]);
      throwIfJobCancelled();
    }catch(error){await Promise.all(destinations.map(f=>rm(f,{force:true})));if(oss)await Promise.allSettled([oss.remove(job.ownerId!,'exports',id),oss.remove(job.ownerId!,'media',mediaId),oss.remove(job.ownerId!,'covers',id),oss.remove(job.ownerId!,'artifacts',`${id}-project`),oss.remove(job.ownerId!,'artifacts',`${id}-template`)]);throw error;}
    const motion = 'motionV2' in rendered.verification ? rendered.verification.motionV2 : undefined;
    const artifact: Artifact = {
      id, ownerId: job.ownerId, sessionId: session.id, messageId: job.messageId,
      kind: 'video', name: draft.title + '.mp4', url: `/api/artifacts/${id}`, downloadUrl: `/api/download/${id}`,
      projectUrl: `/api/artifacts/${id}/project`, coverUrl: `/api/artifacts/${id}/cover`, coverMimeType: 'image/png',
      createdAt: now(), version: state.artifacts.filter(a => a.sessionId === session.id && a.kind === 'video').length + 1,
      duration: draft.duration, format: 'style' in draft ? draft.format : '9:16',
      mediaId, hasNarration: false, hasBgm: science?.bgm ?? false, workflow: structuredClone(job.workflow),
      template: { ...job.template, panels, technicalPassed: true, userAccepted: false,
        boundary: science?.boundary ?? '样片用于构图和动效参考，实际画面为模板动画。',
        basis: science?.basis ?? (template.sample ? [template.sample.source.url] : []),
        animationMode: rendered.verification.animationMode as 'code' | 'declarative',
        sourceHash: rendered.verification.programSourceSha256 || undefined,
        motion: motion ? { meanChangedAreaPct: motion.meanChangedAreaPct, activeFramePct: motion.activeFramePct } : undefined,
      },
    };
    currentTaskExecution()?.guard();state.artifacts.push(artifact);state.media.push({id:mediaId,ownerId:job.ownerId,name:artifact.name,mimeType:'video/mp4',kind:'video',duration:artifact.duration,url:`/api/media/${mediaId}`,createdAt:now(),origin:'generated'});
    job.artifactId = id;
    const description = science ? `${panels}图同屏，${draft.duration}秒单页循环${science.bgm ? '，带循环配乐' : ''}` : `${draft.duration}秒，${artifact.format}，三幕动画`;
    addReply(session, job, `已按「${template.name}」制作《${draft.title}》：${description}。成片、封面和可编辑工程已保存，技术检查通过，待你审阅。`, id);
    await saveState();
    return;
  }
  if(job.kind==='avatar') {
    const source=media.find(m=>m.id===job.avatarSourceId&&m.character?.role==='reference');
    if(!source)throw new Error('形象原图不存在。');
    const imageConfig=await getModelConfig('image');if(!imageConfig)throw new Error('图片模型尚未配置。');
    const compiled=await generateAuthorSprite(await readFile(path.join(mediaDir,source.id)),imageConfig,basicProgress);
    throwIfJobCancelled();const id=randomUUID(),file=path.join(mediaDir,id);
    try{await writeFile(file,compiled.bytes,{mode:0o600});throwIfJobCancelled();}
    catch(error){await rm(file,{force:true});throw error;}
    state.media.push({id,ownerId:job.ownerId,name:source.name+' · 动画',mimeType:'image/png',kind:'image',url:`/api/media/${id}`,createdAt:now(),origin:'generated',character:{role:'sprite',referenceMediaId:source.id,sprite:compiled.sprite}});
    addReply(session,job,`「${source.name}」的 8 帧透明动画已生成并保存到作者形象，默认 6 fps 循环。设为默认作者后，后续视频会使用这个动画。`);
    await saveState();return;
  }
  let avatarPlacement:NonNullable<Session['plan']>['avatars']|undefined;
  let avatarPlanned=false;
  const avatarModeAtStart=session.plan?.authorAvatarMode;
  const avatarTrace=createToolTrace(basicProgress);
  if(job.kind==='plan'&&session.plan&&(excludesAvatar(prompt)||usesAvatar(prompt))){
    const next=structuredClone(session.plan);
    const selected=attached.find(m=>m.character?.role==='sprite')||media.find(m=>m.id===job.authorAvatarId&&m.character?.role==='sprite');
    if(usesAvatar(prompt)&&!selected)throw new Error('请先在作者形象中设定默认动画。');
    const config=await getModelConfig('text',session.modelId);if(!config)throw new Error('作者形象编排需要文本模型。');
    await planAuthorAvatar(next,selected,media,prompt,config,basicProgress);
    next.version=(session.plan.version||0)+1;session.plan=next;
    addReply(session,job,excludesAvatar(prompt)?'已从当前方案移除作者形象，发送“生成成片”可导出。':'已在当前方案加入作者动画，发送“生成成片”可导出。');await saveState();return;
  }
  const reviewRender:typeof reviewBaseRender=(file,next,items,request,_providedPublisher,trustedRequestedAt=Date.parse(message.createdAt))=>withReviewAssets(oss,job.ownerId!,publish=>{
    const run=()=>reviewBaseRender(file,next,items,request,publish,trustedRequestedAt);
    return next.avatars?.length||job.kind==='review'
      ?avatarTrace.run(next.avatars?.length?'review_author_video':'review_existing_video',next.avatars?.length?'检查作者动画、画面与声音':'检查已有成片与声音',{planHash:planHash(next)},run)
      :run();
  });
  const renderPlan:typeof renderBasePlan=async(next,items,dir,out,narration,bgm)=>{
    if(job.kind!=='review'){
      next.authorAvatarMode ??= avatarModeAtStart;
      const selected=attached.find(m=>m.character?.role==='sprite')||media.find(m=>m.id===job.authorAvatarId&&m.character?.role==='sprite');
      if(usesAvatar(prompt)&&!selected)throw new Error('请先在作者形象中设定默认动画。');
      if(!avatarPlanned){
        const config=selected&&await getModelConfig('text',session.modelId);
        if(selected&&!config)throw new Error('作者形象编排需要文本模型。');
        if(config)await planAuthorAvatar(next,selected,media,prompt,config,basicProgress);
        else next.avatars=[];
        avatarPlacement=next.avatars;avatarPlanned=true;
      }
      next.avatars=avatarPlacement?.map(t=>({...t,end:next.targetSeconds}))||[];
      await saveState();
    }
    return next.avatars?.length
      ?avatarTrace.run('render_author_video','渲染作者动画与主视频',{planHash:planHash(next),avatars:next.avatars},()=>renderBasePlan(next,items,dir,out,narration,bgm))
      :renderBasePlan(next,items,dir,out,narration,bgm);
  };
  const prepareSpeech = async () => {
    if (/字幕|精剪|重复|去重|完整句|观点|口播|原声|论证|结论|精彩|钩子|subtitle|caption|fine.cut/i.test(prompt)) {
      for (const item of selectedSources().filter((m) => m.kind === 'video')) await analyzeAudio(item.id);
    }
  };
  if (job.kind === 'understanding') {
    const items = selectedSources().filter((m) => ['audio','video'].includes(m.kind));
    if (!items.length) throw new Error('请先添加或附加要转写的音频或视频素材。');
    const failures: string[]=[];
    const replies = await mapLimited(items,2,async (item) => {
      let result;
      try { result = await analyzeAudio(item.id); }
      catch(error) { const detail=`「${item.name}」${error instanceof Error ? error.message : '音频理解失败'}`;failures.push(detail);job.workflow=[...(job.workflow||[]),{tool:'analyze_audio',stage:`理解原声 ${item.name}`,status:'failed',at:now(),detail}];await saveState();return detail; }
      return `「${item.name}」${result.status === 'no-audio' ? '没有音轨，未调用模型。' : `已保存${result.sentences.length}句原话、${result.sentences.reduce((n,s) => n+s.words.length,0)}个字词时间码及${result.pauses.length}处低音量停顿。\n${result.transcript.slice(0, 1800)}`}`;
    });
    if(failures.length) throw new Error(`音频理解有${failures.length}段待重试，成功素材已保存。${failures.join('；')}`);
    updateReply(session,job,replies.join('\n\n'),'commentary','transcript-details');
    addReply(session,job,`已完成 ${items.length} 段素材的音频理解，逐字稿可在素材库查看和下载。时间码为模型估计。`); return;
  }
  if (job.kind === 'review') {
    const artifact = [...state.artifacts].reverse().find((a) => a.sessionId === session.id && a.kind === 'video' && a.plan);
    if (!artifact?.plan) throw new Error('请先生成成片再进行审查。');
    const file = path.join(exportDir, `${artifact.id}.mp4`); await oss?.ensure(job.ownerId!, 'exports', artifact.id, file);
    const originalRequest=session.messages.find((m)=>m.id===artifact.messageId)?.text||'';
    const requestedAt=artifactReviewRequestedAt(artifact,session.messages);
    artifact.requestedAt??=new Date(requestedAt).toISOString();
    recordVoiceRejection(artifact.plan,media,prompt);await saveState();
    artifact.review = await reviewRender(file, artifact.plan, media, originalRequest+'\n本次补充审查：'+prompt,undefined,requestedAt);
    const issues=artifact.review.checks.filter(c=>!c.passed);
    if(issues.length)updateReply(session,job,issues.map(c=>`${c.name}：${c.detail}`).join('\n\n'),'commentary','review-details');
    addReply(session, job, `${renderReviewSummary(artifact.review)}。成片可继续预览、下载，详细结果见处理过程与作品审查。`, artifact.id); return;
  }

  if (job.kind === 'effect') {
    const available = effects.list().filter((item) => item.enabled);
    const effect = available.find((item) => prompt.includes(item.name)) || available.find((item) => /SOP|步骤|流程推进/i.test(prompt) && item.id === 'sop-flow') || available.find((item) => /因果|返工|人力消耗/.test(prompt) && item.id === 'cause-chain') || available.find((item) => /趋势|增长|柱状/.test(prompt) && item.id === 'data-growth') || available.find((item) => /成果|产出/.test(prompt) && item.id === 'result-reveal') || available.find((item) => /照片|图片|推镜/.test(prompt) && item.id === 'photo-drift') || available.find((item) => /结尾|收束|字幕/.test(prompt) && item.id === 'story-outro') || available[0];
    if (!effect) throw new Error('特效库暂无可用模板，请联系管理员启用。');
    const title = /(?:标题|文案)[：:]?\s*[“「\"]([^”」\"]{1,60})[”」\"]/.exec(prompt)?.[1] || /[“「\"]([^”」\"]{1,60})[”」\"]/.exec(prompt)?.[1];
    const subtitle = /(?:副标题|说明)[：:]?\s*[“「\"]([^”」\"]{1,120})[”」\"]/.exec(prompt)?.[1];
    const visual = attached.find((item) => !item.character && (item.kind === 'image' || item.kind === 'video'));
    const values: Partial<EffectValues> = { ...(title ? { title } : {}), ...(subtitle ? { subtitle } : {}) };
    updateReply(session,job,`已选择「${effect.name}」，正在制作 HTML 动效画面。`,'commentary','effect-design');await saveState();
    if (visual) await oss?.ensure(job.ownerId!, 'media', visual.id, path.join(mediaDir, visual.id));
    const render = await effects.render(effect, values, visual ? { file: path.join(mediaDir, visual.id), kind: visual.kind as 'image' | 'video', mimeType: visual.mimeType } : undefined);
    job.progress = 15; await saveState();
    while (render.status === 'queued' || render.status === 'running') {
      await jobDelay(500);
      job.progress = Math.min(90, (job.progress || 15) + 1);
    }
    if (render.status !== 'succeeded' || !render.file) throw new Error(render.error || '特效渲染失败。');
    updateReply(session,job,'HTML 动效已渲染，正在保存视频和预览文件。','commentary','effect-save');await saveState();
    let id: string = randomUUID(); const mediaId = randomUUID();
    const mediaFile = path.join(mediaDir, mediaId);
    const raw:MediaItem={id:mediaId,ownerId:job.ownerId,name:effect.name+' · HTML 画面',mimeType:'video/mp4',kind:'video',duration:effect.duration,url:`/api/media/${mediaId}`,createdAt:now(),origin:'generated'};
    const effectPlan:NonNullable<Session['plan']>={format:effect.width===effect.height?'1:1':effect.width>effect.height?'16:9':'9:16',targetSeconds:effect.duration,summary:effect.name,clips:[{sourceId:mediaId,start:0,end:effect.duration}]};
    let destination=path.join(exportDir,`${id}.mp4`),effectReview:Artifact['review'];
    const withAuthor=Boolean(job.authorAvatarId||attached.some(m=>m.character?.role==='sprite'));
    try {
      await copyFile(render.file,mediaFile);
      if(withAuthor){
        const available=[...media,raw],result=await renderPlan(effectPlan,available,mediaDir,exportDir);
        id=result.id;destination=result.file;
        effectReview=await reviewRender(destination,effectPlan,available,prompt);
        session.plan=effectPlan;
      }else await copyFile(render.file,destination);
      await oss?.put(job.ownerId!, 'exports', id, destination, 'video/mp4');
      await oss?.put(job.ownerId!, 'media', mediaId, mediaFile, 'video/mp4');
      throwIfJobCancelled();
    } catch (error) {
      await Promise.all([rm(destination, { force: true }), rm(mediaFile, { force: true })]);
      if (oss) await Promise.allSettled([oss.remove(job.ownerId!, 'exports', id), oss.remove(job.ownerId!, 'media', mediaId)]);
      throw error;
    }
    const version = state.artifacts.filter((item) => item.sessionId === session.id && item.kind === 'video').length + 1;
    state.artifacts.push({ id, ownerId: job.ownerId, sessionId: session.id, messageId: message.id, kind: 'video', name: `${effect.name}-v${version}.mp4`, url: `/api/artifacts/${id}`, downloadUrl: `/api/download/${id}`, createdAt: now(), version, duration: effect.duration, format:effectPlan.format, mediaId,...(withAuthor?{plan:structuredClone(effectPlan),planHash:planHash(effectPlan),review:effectReview,workflow:structuredClone(job.workflow)}:{}) });
    state.media.push(raw);
    job.artifactId = id;
    addReply(session, job, `已用「${effect.name}」生成 ${effect.duration} 秒 HTML 动效视频，可预览、下载，也已加入素材库用于后续剪辑。`, id);
    return;
  }
  if (job.kind === 'music') {
    if (/https:\/\/cdn\.pixabay\.com\//i.test(prompt)) {
      const url = pixabayAudioUrl(prompt);
      if (!url) throw new Error('请提供 Pixabay 官方 CDN 的 MP3 下载地址。');
      const downloaded = await downloadPixabayAudio(url);
      job.progress = 55; await saveState();
      const id = randomUUID();
      const file = path.join(mediaDir, id);
      try {
        await writeFile(file, downloaded.bytes, { mode: 0o600 });
        const duration = await probeAudio(file);
        await oss?.put(job.ownerId!, 'media', id, file, 'audio/mpeg');
        state.media.push({ id, ownerId: job.ownerId, name: downloaded.name, mimeType: 'audio/mpeg', kind: 'audio', duration, url: `/api/media/${id}`, createdAt: now(), origin: 'imported', sourceUrl: url.toString() });
        state.bgmBySession[session.id] = id;
      } catch (error) { await rm(file, { force: true }); throw error; }
      addReply(session, job, `已下载并导入「${downloaded.name}」，试听请到素材库；这首音乐已作为当前对话的 BGM。发送“生成成片”即可混音导出。发布前请核对 Pixabay 许可与曲目限制。`);
      return;
    }
    const textConfig = await getModelConfig('text', job.textModel?.id || session.modelId);
    if (!textConfig) throw new Error('文本模型尚未配置，请在管理后台设置 API Key 后重试。');
    const query = await createMusicQueryWithPi(prompt, textConfig, history);
    const result = musicSearchLinks(query);
    addReply(session, job, `已整理 BGM 搜索词「${result.query}」。在下方打开原站试听和下载；下载后添加音频素材，并说“把这段音频作为 BGM”。24bit 曲目的使用权需逐首确认。`);
    const reply = session.messages.find((item) => item.role === 'assistant' && item.jobId === job.id);
    if (reply) reply.musicSearch = result;
    return;
  }
  const creationRoute=dailyTemplate ? {mode:'lesson' as const,export:job.kind==='export',requiresFootage:false,lessonPrompt:prompt} : (job.kind==='plan'||job.kind==='export')?await planCreationRoute({prompt,history,sourceCount:selectedSources().filter(m=>m.kind!=='audio').length,hasPlan:Boolean(session.plan),lesson:session.lessonDraft||session.plan?.lesson,kind:job.kind},async()=>{
    const config=await getModelConfig('text',session.modelId);if(!config)throw new Error('文本模型尚未配置。');return config;
  },basicProgress):undefined;
  if(creationRoute&&creationRoute.mode!=='editing')job.kind=creationRoute.export?'export':'plan';
  if(creationRoute?.mode==='conversation'){
    if(creationRoute.clarification){addReply(session,job,creationRoute.clarification);return;}
    const config=await getModelConfig('text',session.modelId);if(!config)throw new Error('文本模型尚未配置。');
    addReply(session,job,await answerForSessionWithPi({prompt,config,media,history,plan:session.plan,attached,progress:basicProgress,onSection:async(id,text)=>{updateReply(session,job,text,'commentary',id);await saveState();}}));return;
  }
  if(creationRoute?.requiresFootage&&!selectedSources().some(m=>m.kind==='video'||m.kind==='image'))throw new Error('本次要求保留原片、真人或原话，但尚未选定源素材。请添加要剪辑的原片；如果要从零制作主题图解，请说明可自行设计画面。');
  if(creationRoute?.mode==='research'){
    const config=await getModelConfig('text',session.modelId);if(!config)throw new Error('文本模型尚未配置。');
    const result=await researchHotTopics(config,prompt,workflowProgress);
    const directory=path.join(dataDir,'hot-research');await mkdir(directory,{recursive:true});
    await writeFile(path.join(directory,job.id+'.json'),JSON.stringify(result,null,2),{mode:0o600});
    const brief=result.current!;
    addReply(session,job,brief.topics.length?`已查证 ${brief.topics.length} 个可制作选题，新闻窗口为近 ${brief.windowHours} 小时。展开选题可看钩子、图解建议与原文依据；指定标题并说“制作热点视频”即可继续。`:'本次没有找到时效与交叉来源同时满足的选题。已保留实际榜单与来源缺口，暂不能据此制作今日热点视频。');
    const reply=session.messages.find(m=>m.role==='assistant'&&m.jobId===job.id);if(reply)reply.research={brief,references:result.references};return;
  }
  if(!dailyTemplate&&job.kind==='export'&&session.plan?.lesson&&!session.plan.lesson.hotResearch&&!shouldUpdatePlan(prompt,true)){
    const plan=structuredClone(session.plan),result=await renderPlan(plan,media,mediaDir,exportDir);
    const review=await reviewRender(result.file,plan,media,prompt+'，字幕和声音一致性检查');
    await oss?.put(job.ownerId!,'exports',result.id,result.file,'video/mp4');
    session.plan=plan;
    const version=state.artifacts.filter(a=>a.sessionId===session.id&&a.kind==='video').length+1;
    state.artifacts.push({id:result.id,ownerId:job.ownerId,sessionId:session.id,messageId:message.id,kind:'video',name:`轻剪教学视频-v${version}.mp4`,url:`/api/artifacts/${result.id}`,downloadUrl:`/api/download/${result.id}`,createdAt:now(),version,duration:plan.targetSeconds,format:plan.format,plan:structuredClone(plan),workflow:structuredClone(job.workflow||[]),review,planHash:planHash(plan),hasNarration:true,hasBgm:false});
    job.artifactId=result.id;
    addReply(session,job,`教学视频 v${version} 已重新导出：${plan.lesson!.title}，${plan.targetSeconds.toFixed(1)}秒。沿用当前已审查的图解与旁白，${renderReviewSummary(review)}。可预览、下载。`,result.id);return;
  }
  const lessonPrompt=creationRoute?.lessonPrompt;
  if(lessonPrompt&&(job.kind==='export'||job.kind==='plan')){
    const config=await getModelConfig('text',session.modelId);
    if(!config)throw new Error('文本模型尚未配置。');
    const workflow=await runLessonWorkflow({prompt:lessonPrompt,requestedAt:Date.parse(message.createdAt),config,audioConfig:await getModelConfig('audio'),media,dataDir,mediaDir,ownerId:job.ownerId!,checkpointKey:job.id,export:job.kind==='export',
      analyze:(item,file,options)=>audioUnderstanding.analyze(item,file,undefined,options),
      register:async item=>{throwIfJobCancelled();await oss?.put(job.ownerId!,'media',item.id,path.join(mediaDir,item.id),item.mimeType);throwIfJobCancelled();state.media.push(item);await saveState();},
      persist:async next=>{throwIfJobCancelled();session.plan=next;await saveState();},saveDraft:async next=>{throwIfJobCancelled();session.lessonDraft=structuredClone(next);await saveState();},progress:workflowProgress,stage:async stage=>{throwIfJobCancelled();job.stage=stage;await saveState();},
      render:(next,bgm)=>renderPlan(next,media,mediaDir,exportDir,undefined,bgm),review:(file,next)=>reviewRender(file,next,media,lessonPrompt+'，字幕和声音一致性检查',undefined,Date.parse(message.createdAt))});
    if(job.kind==='plan'){
      const r=workflow.report;
      addReply(session,job,`${r.hotResearch?'新闻脚本':'教学脚本'}已整理：${r.title}，${r.chapters.length}章，约${r.requestedSeconds}秒。事实审查${r.factReview?.score}/100。\n${r.chapters.map((c,i)=>`${i+1}. ${c.title}：${c.goal}`).join('\n')}\n发送“生成成片”即可制作。`);return;
    }
    const plan=workflow.plan!,result=workflow.rendered!,review=workflow.review!;
    await oss?.put(job.ownerId!,'exports',result.id,result.file,'video/mp4');
    const version=state.artifacts.filter(a=>a.sessionId===session.id&&a.kind==='video').length+1;
    state.artifacts.push({id:result.id,requestedAt:message.createdAt,ownerId:job.ownerId,sessionId:session.id,messageId:message.id,kind:'video',name:`轻剪${plan.lesson?.hotResearch?'新闻资讯':'教学'}视频-v${version}.mp4`,url:`/api/artifacts/${result.id}`,downloadUrl:`/api/download/${result.id}`,createdAt:now(),version,duration:plan.targetSeconds,format:plan.format,plan:structuredClone(plan),workflow:structuredClone(job.workflow||workflow.events),review,planHash:planHash(plan),hasNarration:true,hasBgm:Boolean(plan.lesson?.presentation?.bgm)});
    job.artifactId=result.id;
    addReply(session,job,`${plan.lesson?.hotResearch?'新闻资讯视频':'教学视频'} v${version} 已生成：${plan.lesson!.title}，${plan.clips.length}章，${plan.targetSeconds.toFixed(1)}秒。${plan.lesson?.hotResearch?'已核验近期报道，完成新闻图解、播报旁白'+(plan.lesson.presentation?.bgm?'与氛围配乐':''):'采用图解画面与统一旁白'}，${renderReviewSummary(review)}。可预览、下载，并展开${plan.lesson?.hotResearch?'新闻':'教学'}脚本和制作记录查看依据。`,result.id);return;
  }
  const coverIntent = /(?:用|把|将|设置|设为|作为|指定|采用|use|set|make).{0,24}(?:封面|cover|thumbnail|poster)|(?:封面|cover|thumbnail|poster).{0,24}(?:设为|作为|使用|用作|as|for)/i.test(prompt);
  const removeCover = /(?:不要|移除|去掉|取消|remove|without|clear).{0,12}(?:封面|cover|thumbnail|poster)/i.test(prompt);
  const withCover = (plan: Session['plan']): NonNullable<Session['plan']> => {
    if (!plan) throw new Error('剪辑方案不存在。');
    if (removeCover) return normalizePlanSummary({ ...plan, coverMediaId: undefined });
    if (!coverIntent) return normalizePlanSummary({ ...plan, coverMediaId: session.plan?.coverMediaId });
    const attachedImage = attached.find((item) => item.kind === 'image');
    const recentImage = [...state.artifacts].reverse().find((item) => item.sessionId === session.id && item.kind === 'image' && item.mediaId);
    const candidate = attachedImage || media.find((item) => item.id === recentImage?.mediaId) || [...media].reverse().find((item) => item.kind === 'image');
    if (!candidate) throw new Error('请先添加一张图片，再指定它作为封面。');
    return normalizePlanSummary({ ...plan, coverMediaId: candidate.id });
  };
  const removeNarration = /(不要|移除|去掉|关闭).{0,8}(口播|配音|旁白|音频)|(?:remove|mute|disable|without).{0,24}(?:narration|voiceover|voice-over|audio)/i.test(prompt);
  const bgmIntent = /(?:bgm|背景音乐|配乐|background music)/i.test(prompt);
  const preserveOriginal = /原声|原音|original audio|不要.{0,8}(?:配音|旁白)|不用.{0,8}(?:配音|旁白)/i.test(prompt);
  if (preserveOriginal) delete state.narrationBySession[session.id];
  const reconstructionPrompt = narrativeRequest(prompt, history, Boolean(session.plan?.reconstruction));
  const reconstruction = Boolean(reconstructionPrompt);
  const selectNarration = !reconstruction && !preserveOriginal && !bgmIntent && /(把|将|用|带|带上|含|包含|加上|加入|合入|配上).{0,12}(口播|配音|旁白|音频)|(?:口播|配音|旁白|音频).{0,12}(加入|合入|配上)|(?:add|include|mix|with).{0,24}(?:narration|voiceover|voice-over|audio)/i.test(prompt);
  const removeBgm = excludesBgm(prompt);
  if (removeBgm) delete state.bgmBySession[session.id];
  else if (bgmIntent) state.bgmBySession[session.id] = /(?:内置|默认|preset).{0,10}(?:bgm|背景音乐|配乐)|(?:bgm|背景音乐|配乐).{0,10}(?:内置|默认|preset)/i.test(prompt)
    ? 'preset' : attached.find((item) => item.kind === 'audio')?.id || state.bgmBySession[session.id] || 'preset';
  if (removeNarration) delete state.narrationBySession[session.id];
  if (selectNarration && !removeNarration && (job.kind === 'plan' || job.kind === 'export')) {
    const attachedAudio = attached.find((item) => item.kind === 'audio');
    const latestAudio = attachedAudio
      ? state.artifacts.find((item) => item.kind === 'audio' && item.mediaId === attachedAudio.id)
      : [...state.artifacts].reverse().find((item) => item.sessionId === session.id && item.kind === 'audio');
    if (!latestAudio) throw new Error('当前对话还没有口播音频，请先通过对话生成口播。');
    state.narrationBySession[session.id] = latestAudio.id;
  }
  if (job.kind === 'plan' && (removeNarration || selectNarration || bgmIntent) && !/(?:剪|分镜|片段|拼接|调整|时长|画幅|比例|排序|制作视频)/.test(prompt)) {
    addReply(session, job, bgmIntent ? (removeBgm ? '已从后续成片中移除背景音乐。' : `已为后续成片选择${state.bgmBySession[session.id] === 'preset' ? '内置轻快配乐' : '所选音频'}，发送“生成成片”即可导出。`) : removeNarration ? '已从后续成片中移除口播音轨。' : '已将现有口播加入成片方案，发送“生成成片”即可导出。');
    return;
  }
  if (job.kind === 'plan' && (coverIntent || removeCover) && !/(剪|片段|时长|画幅|比例|排序|调整|修改|拼接|trim|clip|duration|aspect|ratio|reorder|edit)/i.test(prompt)) {
    if (!session.plan) {
      addReply(session, job, '请先通过对话生成剪辑方案，再指定封面图片。');
      return;
    }
    session.plan = { ...withCover(session.plan), version: (session.plan?.version || 0) + 1 };
    addReply(session, job, removeCover ? '已从后续成片中移除封面。' : '已把所选图片设为当前方案的封面，发送“生成成片”即可导出。');
    return;
  }
  const useEditorial = /精剪|叙事|选句|分镜.*原话|程序化剪辑/.test(prompt) || Boolean(session.plan?.editorial);
  const editorialOptions = async () => {
    const config = await getModelConfig('text', job.textModel?.id || session.modelId);
    if (!config) throw new Error('文本模型尚未配置。');
    const sources = selectedSources().filter((m) => m.kind === 'video');
    if (!sources.length) throw new Error('精剪需要视频素材。');
    return { prompt, config, sources, media, decorate: withCover, previous: session.plan, preserveSelection: Boolean(session.plan?.editorial && /保留当前(?:的)?(?:四段)?(?:分镜|片段)|只(?:修改|修复|调整)字幕/.test(prompt) && !/重新选句|更换|替换|改选/.test(prompt)), transcribe: analyzeAudio, recheckSource, verifySelection: (scenes: Parameters<typeof verifySceneQuotes>[0]) => verifySceneQuotes(scenes,sources,path.join(dataDir,'sentence-audit')), inspect: async (scene: Parameters<typeof inspectScene>[0]) => { await oss?.ensure(job.ownerId!, 'media', scene.sourceId, path.join(mediaDir, scene.sourceId)); return inspectScene(scene, mediaDir, path.join(dataDir, 'scene-understanding')); }, persist: async (plan: NonNullable<Session['plan']>) => { session.plan = plan; await saveState(); }, progress: basicProgress };
  };
  const narrativeOptions = async (exportVideo: boolean, bgmFile?: string): Promise<Parameters<typeof runNarrativeWorkflow>[0]> => {
    const config = await getModelConfig('text', job.textModel?.id || session.modelId);
    if (!config) throw new Error('文本模型尚未配置。');
    // Reconstruct from the original inputs, never mistake generated scenes
    // from the previous revision for a person's recorded testimony.
    const sourceIds = session.plan?.reconstruction ? session.plan.reconstruction.sourceIds || [...new Set(session.plan.reconstruction.beats.flatMap(b => b.evidence ? [b.evidence.sourceId] : []))] : [];
    const sources = (attached.length ? attached : sourceIds.length ? media.filter(m => sourceIds.includes(m.id)) : selectedSources()).filter(m => m.kind === 'video' && !m.generation);
    if (!sources.length) throw new Error('重构知识短片需要真人视频素材。');
    return { prompt: reconstructionPrompt!, config, audioConfig: await getModelConfig('audio'), sources, media, previous: session.plan, mediaDir, dataDir, ownerId: job.ownerId!, export: exportVideo, checkpointKey: job.id,
      originalOnly: !/补充|联网|新增台词|重写台词/.test(reconstructionPrompt!) || /不(?:要)?(?:重新)?(?:生成|合成)配音|只用原话/.test(reconstructionPrompt!),
      voiceAuthorized: voiceReferenceAuthorized(history),
      transcribe: analyzeAudio, verifySelection: scenes => verifySceneQuotes(scenes,sources,path.join(dataDir,'sentence-audit')),
      register: async item => { throwIfJobCancelled();await oss?.put(job.ownerId!, 'media', item.id, path.join(mediaDir,item.id),item.mimeType);throwIfJobCancelled();state.media.push(item);await saveState(); },
      persist: async next => {throwIfJobCancelled();session.plan=next;await saveState();},
      progress: basicProgress,
      render: next => renderPlan(next,media,mediaDir,exportDir,undefined,bgmFile),review: (file,next) => reviewRender(file,next,media,reconstructionPrompt+'，同步字幕') };
  };
  if (job.kind === 'export') {
    if (!reconstruction && !useEditorial && shouldUpdatePlan(prompt, Boolean(session.plan))) {
      await prepareSpeech();
      const editable = selectedSources().filter((item) => item.kind === 'video' || item.kind === 'image');
      if (!editable.length) throw new Error('请先添加视频或图片素材，再说“生成成片”。');
      const textConfig = await getModelConfig('text', job.textModel?.id || session.modelId);
      if (!textConfig) throw new Error('文本模型尚未配置，请在管理后台设置 API Key 后重试。');
      const plan = withCover(await createPlanWithPi(prompt, textConfig, editable, history, session.plan, attached, analyzeAudio, basicProgress));
      session.plan = { ...plan, version: (session.plan?.version || 0) + 1 };
      job.progress = 8; await saveState();
    } else if (coverIntent || removeCover) {
      session.plan = { ...withCover(session.plan), version: (session.plan?.version || 0) + 1 };
    }
    job.progress = 10; await saveState();
    const narrationId = reconstruction ? undefined : state.narrationBySession[session.id];
    const narrationFile = narrationId && state.artifactFiles[narrationId] ? path.join(artifactDir, state.artifactFiles[narrationId]) : undefined;
    const bgmId = reconstruction && !/(?:加入|配上|使用).{0,8}(?:BGM|背景音乐|配乐)/i.test(prompt) ? undefined : state.bgmBySession[session.id];
    const bgmFile = bgmId === 'preset' ? path.join(dataDir, 'preset-bgm.wav') : bgmId && media.some((item) => item.id === bgmId && item.kind === 'audio') ? path.join(mediaDir, bgmId) : undefined;
    if (bgmId && !bgmFile) throw new Error('背景音乐素材已被移除，请重新选择。');
    if (bgmId === 'preset') await writePresetBgm(bgmFile!);
    let plan = session.plan!;
    let result: Awaited<ReturnType<typeof renderPlan>>;
    let review: Awaited<ReturnType<typeof reviewRender>>;
    if (reconstruction && (shouldUpdatePlan(prompt, Boolean(session.plan)) || !session.plan?.reconstruction)) {
      const workflow = await runNarrativeWorkflow(await narrativeOptions(true, bgmFile));
      plan=session.plan=workflow.plan;result=workflow.rendered!;review=workflow.review!;
    } else if (useEditorial && !reconstruction) {
      const workflow = await runEditorialWorkflow({ ...(await editorialOptions()), export: true, reuse: !shouldUpdatePlan(prompt, Boolean(session.plan)),
        render: async (next) => {
          for (const clip of next.clips) await oss?.ensure(job.ownerId!, 'media', clip.sourceId, path.join(mediaDir, clip.sourceId));
          if (narrationId && narrationFile) await oss?.ensure(job.ownerId!, 'artifacts', narrationId, narrationFile);
          if (bgmId && bgmId !== 'preset' && bgmFile) await oss?.ensure(job.ownerId!, 'media', bgmId, bgmFile);
          return renderPlan(next, media, mediaDir, exportDir, narrationFile, bgmFile);
        }, review: (file, next) => reviewRender(file, next, media, prompt) });
      plan = session.plan = workflow.plan; result = workflow.rendered!; review = workflow.review!;
    } else {
    const traceModels = await Promise.all([getModelConfig('text', job.textModel?.id || session.modelId),getModelConfig('understanding')]);
    const exportTrace = createToolTrace(basicProgress,traceModels.flatMap(model=>model?.apiKey?[model.apiKey]:[]));
    for (const clip of plan.clips) await oss?.ensure(job.ownerId!, 'media', clip.sourceId, path.join(mediaDir, clip.sourceId));
    if (narrationId && narrationFile) await oss?.ensure(job.ownerId!, 'artifacts', narrationId, narrationFile);
    if (bgmId && bgmId !== 'preset' && bgmFile) await oss?.ensure(job.ownerId!, 'media', bgmId, bgmFile);
    if (plan.coverMediaId) await oss?.ensure(job.ownerId!, 'media', plan.coverMediaId, path.join(mediaDir, plan.coverMediaId));
    updateReply(session,job,'方案已确认，正在渲染画面、字幕和声音。','commentary','basic-render');await saveState();
    result = await exportTrace.run('render_video','合成剪辑成片',{planHash:planHash(plan),clips:plan.clips.length,seconds:plan.targetSeconds},()=>renderPlan(plan, media, mediaDir, exportDir, narrationFile, bgmFile));
    job.progress = 90; await saveState();
    updateReply(session,job,'成片已渲染，正在检查画面、字幕和声音。','commentary','basic-review');await saveState();
    review = await exportTrace.run('review_video','独立检查成片',{artifactId:result.id,planHash:planHash(plan)},()=>reviewRender(result.file, plan, media, prompt));
    const correctable = review.status === 'needs-review' && review.checks.some((c) => !c.passed && ['实际时长', '字幕执行', '字幕原话', '字幕时间映射', '覆盖层执行', '对比关键词覆盖', '推镜执行', '转场执行', '响度归一化执行', '完整句子', '人声响度', '分段人声响度一致性', '段落衔接音量跳变', '段内音量稳定性', '声音峰值与削波', '成片语义审查'].includes(c.name) && c.detail !== '未完成，不能视为通过');
    if (correctable) {
      const textConfig = await getModelConfig('text', job.textModel?.id || session.modelId);
      if (textConfig) {
        try {
          const findings = review.checks.filter((c) => !c.passed).map((c) => `${c.name}：${c.detail}`).join('；');
          const repairedBase = withCover(await exportTrace.run('repair_edit','根据成片检查返修剪辑',{findings},()=>createPlanWithPi(`${prompt}\n成片审查发现：${findings}。请修复上述问题，保留其他已有设置，不编造素材。`, textConfig, selectedSources().filter((m) => m.kind !== 'audio'), history, plan, attached, analyzeAudio, basicProgress)));
          const repaired = { ...repairedBase, version: (plan.version || 0) + 1 };
          for (const clip of repaired.clips) await oss?.ensure(job.ownerId!, 'media', clip.sourceId, path.join(mediaDir, clip.sourceId));
          const repairedResult = await exportTrace.run('render_video','合成返修成片',{planHash:planHash(repaired),clips:repaired.clips.length,seconds:repaired.targetSeconds},()=>renderPlan(repaired, media, mediaDir, exportDir, narrationFile, bgmFile));
          const repairedReview = await exportTrace.run('review_video','复查返修成片',{artifactId:repairedResult.id,planHash:planHash(repaired)},()=>reviewRender(repairedResult.file, repaired, media, prompt));
          // Keep the first result if the attempted repair made its checks worse.
          if (repairedReview.score >= review.score && repairedReview.checks.filter((c) => !c.passed).length <= review.checks.filter((c) => !c.passed).length) {
            plan = repaired; session.plan = plan;
            result = repairedResult; review = repairedReview; if (review.semantic) review.semantic.repaired = true;
          }
        } catch { throwIfJobCancelled();review.limitations.push('自动返修未完成，保留原成片及审查问题，可继续修改。'); }
      }
    }
    }
    const id = result.id;
    const cover = plan.coverMediaId ? media.find((item) => item.id === plan.coverMediaId && item.kind === 'image') : undefined;
    if (plan.coverMediaId && !cover) throw new Error('封面图片素材已被移除，请重新指定。');
    if (cover) await copyFile(path.join(mediaDir, cover.id), path.join(exportDir, `${id}-cover.${extFor(cover.mimeType)}`));
    try {
      await oss?.put(job.ownerId!, 'exports', id, result.file, 'video/mp4');
      if (cover) await oss?.put(job.ownerId!, 'covers', id, path.join(exportDir, `${id}-cover.${extFor(cover.mimeType)}`), cover.mimeType);
    } catch (error) {
      if (oss) await Promise.allSettled([oss.remove(job.ownerId!, 'exports', id), oss.remove(job.ownerId!, 'covers', id)]);
      throw error;
    }
    const version = state.artifacts.filter((item) => item.sessionId === session.id && item.kind === 'video').length + 1;
    const artifact: Artifact = { id, ownerId: job.ownerId, sessionId: session.id, messageId: message.id, kind: 'video', name: `轻剪成片-v${version}.mp4`, url: `/api/artifacts/${id}`, downloadUrl: `/api/download/${id}`, createdAt: now(), version, duration: plan.targetSeconds, format: plan.format, plan: structuredClone(plan), workflow: job.workflow ? structuredClone(job.workflow) : undefined, review, planHash: planHash(plan), hasNarration: Boolean(narrationFile || plan.reconstruction?.beats.some(b=>b.mode==='generated')), hasBgm: Boolean(bgmFile), ...(cover ? { coverUrl: `/api/artifacts/${id}/cover`, coverMimeType: cover.mimeType } : {}) };
    state.artifacts.push(artifact); job.artifactId = id;
    addReply(session, job, `成片 v${version} 已生成，${renderReviewSummary(review)}，可以预览并下载。${narrationFile ? '已合入口播音频。' : ''}${bgmFile ? '已合入背景音乐。' : ''}`, id);
    return;
  }
  const textConfig = await getModelConfig('text', job.textModel?.id || session.modelId);
  if (!textConfig) throw new Error('文本模型尚未配置，请在管理后台设置 API Key 后重试。');
  if (job.kind === 'image') {
    const imageConfig = await getModelConfig('image');
    if (!imageConfig) throw new Error('图片模型尚未配置，请在管理后台设置 API Key 后重试。');
    const imagePrompt = await createImagePromptWithPi(prompt, textConfig, history);
    job.progress = 35; await saveState();
    const referenceItem = attached.find((item) => item.kind === 'image');
    if (referenceItem) await oss?.ensure(job.ownerId!, 'media', referenceItem.id, path.join(mediaDir, referenceItem.id));
    const reference = referenceItem ? { bytes: await readFile(path.join(mediaDir, referenceItem.id)), mimeType: referenceItem.mimeType } : undefined;
    const result = await generateImage(imagePrompt, imageConfig, reference);
    const artifact = await addArtifact(session, job, 'image', `轻剪图片-${new Date().toISOString().slice(0, 10)}.${extFor(result.mimeType)}`, result.bytes, result.mimeType);
    job.artifactId = artifact.id; addReply(session, job, '图片已生成。你可以预览、下载，或继续通过对话调整。', artifact.id);
    return;
  }
  if (job.kind === 'audio') {
    const narration = await createNarrationWithPi(prompt, textConfig, history);
    updateReply(session,job,`口播文案：\n${narration}`,'commentary','narration-script');
    updateReply(session,job,'文案已准备，正在合成音频。','commentary','narration-render');
    job.progress = 35; await saveState();
    const audioConfig = await getModelConfig('audio');
    if (!audioConfig) throw new Error('音频模型尚未配置，请在管理后台设置 API Key 后重试。');
    const result = await generateAudio(narration, audioConfig);
    const artifact = await addArtifact(session, job, 'audio', `轻剪口播-${new Date().toISOString().slice(0, 10)}.${extFor(result.mimeType)}`, result.bytes, result.mimeType, narration, result.durationSec);
    job.artifactId = artifact.id; addReply(session, job, '口播音频已生成，可试听和下载。完整文案见处理过程。', artifact.id);
    return;
  }
  const editable = selectedSources().filter((item) => item.kind === 'video' || item.kind === 'image');
  const isEditRequest = /(剪|字幕|缩放|转场|分镜|镜头|片段|分割|裁|时长|比例|画幅|排序|节奏|拼接|视频|调整|修改|做一个)|(?:trim|split|cut|clip|duration|aspect|ratio|reorder|pace|edit|video)/i.test(prompt);
  if ((isEditRequest || reconstruction) && editable.length) {
    let plan: NonNullable<Session['plan']>;
    if (reconstruction) {
      const workflow = await runNarrativeWorkflow(await narrativeOptions(false));
      plan = workflow.plan; session.plan = plan;
    } else if (useEditorial) {
      const workflow = await runEditorialWorkflow({ ...(await editorialOptions()), export: false, render: async () => { throw new Error('本次仅生成方案。'); }, review: (file, next) => reviewRender(file, next, media, prompt) });
      plan = workflow.plan; session.plan = plan;
    } else {
      await prepareSpeech();
      plan = withCover(await createPlanWithPi(prompt, textConfig, editable, history, session.plan, attached, analyzeAudio, basicProgress));
      session.plan = { ...plan, version: (session.plan?.version || 0) + 1 };
    }
    addReply(session, job, `${plan.summary} 已整理 ${plan.clips.length} 个片段，合计约 ${plan.targetSeconds} 秒。${bgmIntent ? '已加入背景音乐。' : ''}继续告诉我怎么调整，或发送“生成成片”。`);
  } else addReply(session, job, await answerForSessionWithPi({prompt,config:textConfig,media,history,plan:session.plan,attached,progress:basicProgress,onSection:async(id,text)=>{updateReply(session,job,text,'commentary',id);await saveState();}}));
}
const jobQueue = createJobQueue({
  concurrency: {work:1,chat:2,research:2},
  jobs: () => state.jobs,
  execute: processQueuedJob,
  onError: (job, error) => console.error(JSON.stringify({ event: 'job.queue-error', jobId: job.id, failure: executionFailure(error) })),
});
function processQueue() { return withoutJobSignal(() => jobQueue.dispatch()); }
async function processQueuedJob(job: Job) {
      const attempt = beginJobAttempt(job, runtimeImplementation.revision, now());
      let transport: NonNullable<NonNullable<Job['attempts']>[number]['transport']> = [];
      let modelSecrets: string[] = [];
      job.status = 'running'; job.updatedAt = now(); job.progress = 5; job.error = undefined;
      const activeSession=getSession(job.sessionId);
      if(activeSession)updateReply(activeSession,job,job.interaction==='chat'?'正在回复…':job.interaction==='explore'?'正在梳理你的问题。':'收到请求，正在理解制作要求并规划执行步骤。','commentary','start');
      await saveState();
      try {
        await jobRunner.run(job, async () => {
          try {
          let models = evaluationJobModels.get(job.id);
          if (isEvaluationOwner(job.ownerId) && !models) throw new EvaluationError('评测模型快照已中断，请重新运行评测。');
          if (!models) {
            const [text, image, audio, understanding] = await Promise.all([getModelConfig('text', activeSession?.modelId), getModelConfig('image'), getModelConfig('audio'), getModelConfig('understanding')]);
            models = { text, image, audio, understanding, textFallbacks: await getTextFallbackConfigs(text), understandingFallbacks: await getUnderstandingFallbackConfigs(understanding) };
          }
          job.textModel = models.text ? { id: models.text.id, name: models.text.name, modelId: models.text.modelId } : undefined;
          modelSecrets = snapshotModels(models).flatMap(model => model?.apiKey ? [model.apiKey] : []);
          await saveState();
          if (!isEvaluationOwner(job.ownerId) && !auth.listUsers().some(user => user.id === job.ownerId)) throw new CreditError('任务所属账户不存在，无法记录积分用量。', 'CREDIT_OWNER_MISSING', 409);
          const runtime = await extensions.runtime(job.ownerId!, job.capabilities || activeSession?.capabilities, async events => {
            job.workflow = structuredClone([...(job.workflow || []).filter(event => !events.some(value => value.callId === event.callId)), ...events]);
            if(activeSession) recordWorkflowReply(activeSession,job,events);
            job.stage = [...events].reverse().find(event => event.status === 'running')?.stage || events.at(-1)?.stage;
            await saveState();
          });
          job.taskSpec ||= createTaskSpec(activeSession?.messages.filter(m=>m.createdAt<=job.createdAt)||[],activeSession?.messages.find(m=>m.id===job.messageId)?.text||job.kind,job.template?.id);
          if(activeSession){activeSession.taskRevisions||={};activeSession.taskRevisions[job.taskSpec.id]??=job.taskSpec.revision;}
          await saveState();
          const execute = () => withAgentRuntime(runtime, async()=>{
            const manifest={models:snapshotModels(models!).map(({id,modelId,provider,baseUrl})=>({id,modelId,provider,baseUrl})),capabilities:job.capabilities,extensions:runtime.fingerprint,template:job.template,film:job.filmTask,mv:job.mvTask};
            const assertTemplate = async () => {
              if (!job.template) return;
              const entry = videoTemplates.find(t => t.id === job.template!.id);
              if (!entry || (await loadVideoTemplate(entry)).skillHash !== job.template.skillHash&&!job.stickerGenerationTask) {
                throw new Error('模板执行文件已变化，请使用最新模板重新运行。');
              }
            };
            await assertTemplate();
            const environmentHash=await captureTaskEnvironment(root,manifest);
            if(job.stickerGenerationTask&&attempt.reason==='retry'&&!isEvaluationOwner(job.ownerId)){
              const task=job.stickerGenerationTask;
              await prepareStickerExecutionRetry({directory:path.join(dataDir,'agent-runs',job.id),spec:job.taskSpec!,environmentHash,attemptId:attempt.id,timeoutMs:taskTimeoutMs(job.ownerId,undefined),assertCurrent:()=>assertTaskRevision(job.taskSpec!,getSession(job.sessionId)?.taskRevisions),validate:async()=>{
                const project=await stickerStudio.load(job.ownerId!,task.projectId),source=state.media.find(item=>item.id===project.recipe.referenceMediaId&&owned(item,job.ownerId!)&&item.kind==='image');
                if(!source)throw Error('角色参考素材不存在，请重新上传后确认样张。');
                const file=path.join(mediaDir,source.id);await oss?.ensure(job.ownerId!,'media',source.id,file);return stickerStudio.retryProof(job.ownerId!,task,await readFile(file));
              }});
            }
            return withTaskExecution({timeoutMs:!isEvaluationOwner(job.ownerId)&&job.researchMode==='deep'?null:taskTimeoutMs(job.ownerId,evaluationJobDeadlines.get(job.id)),ledgerDirectory:path.join(dataDir,'agent-effects',job.taskSpec!.id),maxCredits:process.env.QINGJIAN_TASK_MAX_CREDITS===undefined?undefined:Number(process.env.QINGJIAN_TASK_MAX_CREDITS),spec:job.taskSpec!,directory:path.join(dataDir,'agent-runs',job.id),environmentHash,
              assertCurrent:()=>assertTaskRevision(job.taskSpec!,getSession(job.sessionId)?.taskRevisions),
              assertEnvironment:async()=>{await assertTemplate();await runtime.assertFresh?.();if(environmentHash!==await captureTaskEnvironment(root,manifest))throw Error('执行环境已变化，旧验收不能用于交付。');},
            },()=>withModelSnapshot(models!,()=>performJob(job)));
          });
          return await (isEvaluationOwner(job.ownerId) ? execute() : withCreditUsage(credits, job.ownerId!, job.creditTaskId ?? job.id, execute,{checkBalance:job.mvTask?.phase==='produce'}));
          } finally { transport = getJobTransportDiagnostics(); }
        });
        job.status = 'succeeded'; job.progress = 100;
      }
      catch (error) {
        if (error instanceof JobCancelledError || job.stopRequestedAt) {
          job.status = 'cancelled'; job.cancelledAt = now(); job.progress = undefined; job.error = undefined; job.stage = '已停止运行';
          const session = getSession(job.sessionId);
          if (session) addReply(session, job, job.cancelReason==='superseded'?'要求已更新，旧版本执行已停止；已完成的结果保留。':'已停止运行。已完成的步骤和生成结果已保留。');
        } else {
          job.status = 'failed'; job.progress = undefined;
          job.failure = executionFailure(error, modelSecrets);
          job.stage = job.failure.origin?.stage || job.stage;
          transport = transport.length ? transport : jobErrorDiagnostics(error);
          job.error = jobFailureMessage(error, job.stage, modelSecrets);
          console.error(JSON.stringify({ event: 'job.failed', jobId: job.id, attemptId: attempt.id, revision: attempt.revision, kind: job.kind, stage: job.stage, model: job.textModel, failure: job.failure, transport }));
          const session = getSession(job.sessionId);
          if (session) addReply(session, job, `本次处理未完成：${job.error}`);
        }
      }
      job.updatedAt = now();
      finishJobAttempt(job, job.updatedAt, transport, job.failure);
      if (job.status !== 'failed') console.info(JSON.stringify({ event: 'job.finished', jobId: job.id, attemptId: attempt.id, revision: attempt.revision, status: job.status, kind: job.kind, artifactId: job.artifactId, durationMs: Date.parse(job.updatedAt) - Date.parse(attempt.startedAt), recoveredRequests: transport.filter(d => d.outcome === 'recovered').length }));
      evaluationJobModels.delete(job.id);
      evaluationJobDeadlines.delete(job.id);
      const session = getSession(job.sessionId); if (session) session.updatedAt = now();
      await saveState();
      if(job.ownerId&&!isEvaluationOwner(job.ownerId)&&['succeeded','failed'].includes(job.status))try{
        const kind=job.interaction==='chat'||job.interaction==='explore'?'reply':'task';
        await notifications.record({id:job.id+':'+attempt.id,ownerId:job.ownerId,jobId:job.id,sessionId:job.sessionId,kind,title:session?.title||'轻喵任务',result:job.status==='failed'?'未能完成，点击查看原因':kind==='reply'?'轻喵已回复，点击查看':'任务已完成，点击查看结果',status:job.status as 'succeeded'|'failed',at:job.updatedAt});
        void notifications.flush().catch(()=>console.warn('Completion notification delivery deferred.'));
      }catch{console.warn('Completion notification could not be recorded.');}
}

async function enqueueAgentMessage(session: Session, text: string, attachmentIds: string[], voiceTicket?: string, modelSnapshot?:ModelSnapshot, interaction?: Job['interaction'], researchMode?:Job['researchMode'], stickerTask?:Job['stickerTask'],imageAdmission?:string): Promise<Job> {
  const selection = interaction === 'chat' || interaction === 'explore'
    ? { kind: 'plan' as const, template: undefined }
    : resolveTemplateRequest(text, session, videoTemplates);
  const template = selection.template && await loadVideoTemplate(selection.template);
  const creditTaskId = isEvaluationOwner(session.ownerId) ? undefined : imageAdmission??await credits.admit(session.ownerId!, text, voiceTicket);
  const createdAt = now();
  const message: ChatMessage = { id: randomUUID(), role: 'user', text, createdAt, attachmentIds };
  const job: Job = { id: randomUUID(), ownerId: session.ownerId, sessionId: session.id, messageId: message.id, kind: selection.kind, status: 'queued', createdAt, updatedAt: createdAt, progress: 0, ...(template ? { template: templateSelection(template) } : {}) };
  if (interaction) job.interaction = interaction;
  if(stickerTask)job.stickerTask=structuredClone(stickerTask);
  if(interaction==='chat'||interaction==='explore')job.researchMode=resolveResearchMode(text,researchMode);else if(researchMode)job.researchMode=researchMode;
  job.taskSpec=createTaskSpec([...session.messages,message],text,selection.template?.id,priorTaskSpec(session,selection.template?.id));if(selection.template)(session.taskSpecsByTemplate||={})[selection.template.id]=job.taskSpec;if(!wantsConversation(text))session.taskSpec=job.taskSpec;session.taskRevisions||={};session.taskRevisions[job.taskSpec.id]=job.taskSpec.revision;
  jobRunner.supersede(state.jobs,job.taskSpec,now());
  job.creditTaskId = creditTaskId;
  if(selection.template&&!wantsConversation(text)){if(session.templateId!==selection.template.id){session.templateDraft=undefined;session.creativeDraft=undefined;}session.templateId=selection.template.id;}
  job.capabilities = structuredClone(session.capabilities || defaultAgentCapabilities());
  // Freeze the selected asset when the request is accepted, so a UI switch
  // during a long render cannot change this job's author identity.
  job.authorAvatarId=state.profiles[session.ownerId!]?.settings.authorAvatarId||null;
  message.jobId = job.id;
  session.messages.push(message);
  if (session.title === '新对话' || session.title === '新会话') session.title = summarizeTitle(text);
  session.updatedAt = createdAt;
  if(modelSnapshot)evaluationJobModels.set(job.id,modelSnapshot);
  // Both workers must see a complete session and frozen dispatch mode.
  if (!state.sessions.includes(session)) state.sessions.unshift(session);
  state.jobs.push(job);
  return job;
}
const runtimeImplementation = await evaluationImplementation(root);
const evaluations = createEvaluations({
  dataDir,
  implementation: runtimeImplementation,
  models: async preferred => {
    const [text, audio, understanding, image] = await Promise.all([getModelConfig('text', preferred), getModelConfig('audio'), getModelConfig('understanding'), getModelConfig('image')]);
    return { text, audio, understanding, image, textFallbacks: await getTextFallbackConfigs(text), understandingFallbacks: await getUnderstandingFallbackConfigs(understanding) };
  },
  stop: async runId => {
    for (const session of state.sessions.filter(s => s.ownerId?.startsWith(`evaluation:${runId}:`))) jobRunner.stopSession(state.jobs, session.ownerId!, session.id, now());
    await persistState();
  },
  artifactFile: (runId, resultId, artifactId) => {
    const artifact = state.artifacts.find(a => a.id === artifactId && a.ownerId === `evaluation:${runId}:${resultId}`);
    return artifact ? artifactFile(artifact) || undefined : undefined;
  },
  execute: async (test, context) => {
    const ownerId = `evaluation:${context.runId}:${context.resultId}`, session = { ...newSession(context.models.text!.id), ownerId, title: `评测 · ${test.name}` };
    const sources: MediaItem[] = [];
    for (const fixture of context.fixtures) {
      if (context.signal.aborted) throw new EvaluationError('评测已停止。');
      if (await evaluationFileHash(fixture.file) !== fixture.sha256) throw new EvaluationError('评测素材哈希已改变，请重新上传并绑定。');
      const id = randomUUID(); await copyFile(fixture.file, path.join(mediaDir, id));
      sources.push({ id, ownerId, name: fixture.name, kind: 'video', mimeType: 'video/mp4', duration: fixture.duration, hasAudio: fixture.hasAudio, shots: fixture.shots.map(s => ({ ...s, thumbnailUrl: '' })), url: `/api/media/${id}`, origin: 'upload', createdAt: now() });
    }
    state.sessions.push(session); state.media.push(...sources); await saveState();
    const sourceIds = sources.map(m => m.id), jobs: Job[] = [];
    const onAbort = () => { jobRunner.stopSession(state.jobs, ownerId, session.id, now()); void persistState().catch(() => undefined); };
    context.signal.addEventListener('abort', onAbort, { once: true });
    try {
      for (const text of test.messages) {
        if (context.signal.aborted) throw new EvaluationError('评测已停止。');
        if (wantsScheduleManagement(text)) throw new EvaluationError('视频评测不执行定时任务管理，请填写研究、剪辑或视频制作指令。');
        const job = await enqueueAgentMessage(session, text, sourceIds); jobs.push(job); evaluationJobModels.set(job.id, context.models);
        evaluationJobDeadlines.set(job.id, context.deadlineAt);
        await saveState(); await context.progress({ jobs }); void processQueue();
        while (['queued','running','stopping'].includes(job.status)) {
          if (context.signal.aborted) onAbort();
          await new Promise(resolve => setTimeout(resolve, 1000)); await context.progress({ jobs });
        }
        if (job.status !== 'succeeded') throw new EvaluationError(job.error || '评测执行已停止。');
      }
      const last = jobs.at(-1), artifact = state.artifacts.find(a => a.id === last?.artifactId && a.ownerId === ownerId && a.kind === 'video');
      const file = artifact && artifactFile(artifact);
      if (!artifact || !file) throw new EvaluationError('最后一轮指令未生成视频，不能视为完成评测。');
      return { artifact: structuredClone(artifact), file, media: state.media.filter(m => m.ownerId === ownerId), sourceIds, workflow: jobs.flatMap(j => j.workflow || []) };
    } finally {
      context.signal.removeEventListener('abort', onAbort);
      const unfinished = jobs.some(job => ['queued','running','stopping'].includes(job.status));
      if (unfinished) jobRunner.stopSession(state.jobs, ownerId, session.id, now());
      for (const job of jobs) { evaluationJobModels.delete(job.id); evaluationJobDeadlines.delete(job.id); }
      if (unfinished) await persistState();
    }
  },
});
await evaluations.init();
const releaseEvaluations = createReleaseEvaluations({ dataDir, implementation: runtimeImplementation, evaluations, onError: error => console.error(JSON.stringify({ event: 'release-evaluation.error', failure: executionFailure(error) })) });
try { await releaseEvaluations.init(); }
catch (error) { console.error(JSON.stringify({ event: 'release-evaluation.init-failed', failure: executionFailure(error) })); }

const app = express();
const creativePreviews=createCreativePreviews(publicBase);creativePreviews.mount(app);
const mediaPlayback=createMediaPlayback({base:publicBase,lookup:(ownerId,kind,id)=>{
 if(kind==='media'){const m=state.media.find(m=>m.id===id&&m.ownerId===ownerId&&m.kind==='video');if(!m)return;return {mimeType:m.mimeType,filename:m.name,prepare:async()=>{const file=path.join(mediaDir,m.id);await oss?.ensure(ownerId,'media',m.id,file);return file;}};}
 const a=state.artifacts.find(a=>a.id===id&&a.ownerId===ownerId&&a.kind==='video'),file=a&&artifactFile(a);if(!a||!file)return;return {mimeType:'video/mp4',filename:a.name.endsWith('.mp4')?a.name:a.name+'.mp4',prepare:async()=>{await oss?.ensure(ownerId,'exports',a.id,file);return file;}};
}});mediaPlayback.mountPublic(app);
app.set('trust proxy', 'loopback');
app.use(express.json({ limit: '1mb' }));
const auth = createAuth(dataDir, publicBase);
await auth.load();
const notifications=await createNotifications(path.join(dataDir,'notifications.json'),{identity:auth.wechatIdentity}).catch(()=>{console.warn('Notifications unavailable; original records preserved.');return disabledNotifications();});
const notificationTimer=setInterval(()=>{void notifications.flush().catch(()=>console.warn('Completion notification delivery deferred.'));},10000);notificationTimer.unref();
const credits = createCredits(dataDir);
await credits.load(auth.listUsers());
await credits.releaseInactiveImages(state.jobs.filter(isActiveJob).map(j=>j.creditTaskId).filter((id):id is string=>Boolean(id)));
let workShareRewards:ReturnType<typeof createWorkShareRewards>|undefined;
afterStateSaved=async()=>{
  await credits.releaseTerminalImages(state.jobs.filter(j=>!isActiveJob(j)).map(j=>j.creditTaskId).filter((id):id is string=>Boolean(id)));
  for(const job of state.jobs)if(job.status==='failed'&&job.stickerGenerationTask&&job.ownerId&&(job.failure?.code==='STICKER_STORAGE_LOW'||/表情制作空间不足/.test(job.failure?.message||'')))await credits.refundImageProject(job.ownerId,job.stickerGenerationTask.projectId,job.stickerGenerationTask.phase,'服务器制作空间故障，退回本次失败阶段已扣图片积分；已保存图片继续保留，复用不重复扣费。');
  await workShareRewards?.settle();
};
await afterStateSaved();
const adminAuth = createAdminAuth(dataDir);
await adminAuth.load();
adminAuth.mount(app);
mountAdminRoutes(app, effects, adminAuth, publicBase, evaluations, releaseEvaluations);
mountCreditAdminRoutes(app, credits, adminAuth, auth.listUsers);
await mountTemplateTestRoutes(app,{
  dataDir,templates:videoTemplates,adminAuth,
  async start(id,prompt,modelId){
    const sticker=prompt.startsWith('@动态表情套装 ');
    const config=await getModelConfig('text',modelId||await getDefaultTextModelId());
    if(!config&&!sticker)throw new Error('请先配置可用的文本模型，再运行模板测试。');
    const session={...newSession(config?.id||null),ownerId:`evaluation:template:${id}`,title:'视频模板测试'};
    const modelSnapshot:ModelSnapshot={text:config,image:null,audio:null,understanding:null,textFallbacks:await getTextFallbackConfigs(config)};
    state.sessions.push(session);const job=await enqueueAgentMessage(session,prompt,[],undefined,modelSnapshot,undefined,undefined,sticker?defaultStickerTask(await loadStickerPack()):undefined);
    await saveState();return {session,job};
  },
  job:id=>state.jobs.find(j=>j.id===id),artifact:job=>state.artifacts.find(a=>a.id===job.artifactId&&a.ownerId===job.ownerId&&a.sessionId===job.sessionId),
  async stop(sessionId,ownerId){jobRunner.stopSession(state.jobs,ownerId,sessionId,now());await persistState();},
  preview:a=>a.kind==='game'?creativePreviews.issue(path.join(exportDir,`${a.id}-game`),'index.html',a.creative?.artifactHash):undefined,
  asset:(a,kind)=>a.kind==='game'?(kind==='project'?path.join(exportDir,`${a.id}-project.zip`):kind==='cover'?path.join(exportDir,`${a.id}-cover.jpg`):kind==='report'?path.join(exportDir,`${a.id}-template.json`):undefined):kind==='video'?path.join(exportDir,`${a.id}.mp4`):kind==='cover'?path.join(exportDir,`${a.id}-cover.png`):kind==='project'?path.join(exportDir,`${a.id}-project.zip`):path.join(exportDir,`${a.id}-template.json`),
  dispatch:()=>{void processQueue();},
});
app.get('/api/effects', (_request, response) => response.json({ effects: effects.list().filter((item) => item.enabled).map(({ id, name, description, duration, width, height }) => ({ id, name, description, duration, width, height })) }));
app.get('/api/effects/assets/:id', async (request, response) => {
  const asset = effects.getAsset(request.params.id);
  if (!asset) return response.status(404).json({ error: '素材不存在。' });
  try { response.type(asset.mimeType).sendFile(await effects.ensureAsset(asset)); }
  catch { response.status(404).json({ error: '素材文件不存在。' }); }
});
// Packaged sample assets are public. Native image and video players do not use the API session cookie.
app.get('/api/templates/:id/sample/:kind', (request, response) => {
  const template = videoTemplates.find(item => item.id === request.params.id && item.sample);
  const asset = request.params.kind === 'video' ? 'sample.mp4' : request.params.kind === 'poster' ? 'poster.png' : undefined;
  if (!template || !asset) return response.status(404).json({ error: '样片不存在。' });
  return response.sendFile(asset, { root: path.join(template.directory, 'assets'), maxAge: '1h' });
});
mountStickerSamples(app);
const stickerShares=createStickerShares(dataDir,stickerStudio,publicBase);stickerShares.mountPublic(app);
const videoShares=createVideoShares({dataDir,base:publicBase,artifact:(ownerId,id)=>state.artifacts.find(a=>a.id===id&&a.ownerId===ownerId&&a.kind==='video'),prepare:async a=>{const file=artifactFile(a);if(!file)throw Error('作品文件不可用。');await oss?.ensure(a.ownerId!,'exports',a.id,file);return file;}});videoShares.mountPublic(app);
const creditTasks=(ownerId:string,test:(j:Job)=>boolean)=>[...new Set(state.jobs.filter(j=>j.ownerId===ownerId&&test(j)).map(j=>j.creditTaskId).filter((id):id is string=>Boolean(id)))];
workShareRewards=createWorkShareRewards({dataDir,credits,identity:auth.wechatIdentity,state:()=>state,
 resolve:async(kind,token)=>{if(kind==='sticker'){const s=await stickerShares.load(token);if(!await stickerShares.current(s))throw Error('作品已更新。');const p=await stickerStudio.view(s.ownerId,s.projectId);return {ownerId:s.ownerId,key:'sticker:'+s.projectId,complete:p.ready&&s.items.length===24,taskIds:creditTasks(s.ownerId,j=>j.stickerGenerationTask?.projectId===s.projectId)};}
 const s=await videoShares.load(token),job=state.jobs.find(j=>j.ownerId===s.ownerId&&j.artifactId===s.artifactId&&j.status==='succeeded');return {ownerId:s.ownerId,key:'video:'+s.artifactId,complete:Boolean(job),taskIds:creditTasks(s.ownerId,j=>job?.mvTask?j.mvTask?.projectId===job.mvTask.projectId:j.artifactId===s.artifactId)};},
 stickerOutput:async job=>{if(!job.ownerId||!job.stickerGenerationTask||!['samples','batch'].includes(job.stickerGenerationTask.phase))return false;try{const p=await stickerStudio.view(job.ownerId,job.stickerGenerationTask.projectId);return job.stickerGenerationTask.phase==='batch'?p.ready:Boolean(p.previewHash);}catch{return false;}}
});await workShareRewards.load();await workShareRewards.settle();

app.get('/api/sticker-styles/:id',(_q,r)=>{const file=stickerStyleFile(_q.params.id);if(!file)return r.status(404).end();r.sendFile(file,{maxAge:'1h'});});
auth.mount(app, credits.readiness, user => credits.snapshot(user.id));
mediaPlayback.mountOwned(app);
mountArtifactThumbnails(app,{directory:path.join(dataDir,'artifact-thumbnails'),lookup:(owner,id)=>state.artifacts.find(a=>a.id===id&&a.ownerId===owner&&a.kind==='video'),prepare:async a=>{const file=artifactFile(a);if(!file)throw Error('作品不存在。');if(existsSync(file))return file;const remote=await oss?.signedReadUrl(a.ownerId!,'exports',a.id);if(remote)return remote;return file;}});
stickerShares.mountPrivate(app);videoShares.mountPrivate(app);
app.post('/api/work-shares/use',async(q,r)=>{try{const b=q.body||{};if(!['sticker','video'].includes(b.kind)||typeof b.token!=='string'||!/^[a-f0-9]{48}$/.test(b.token))throw Error('作品链接无效。');await workShareRewards!.attribute(userOf(q).id,b.kind,b.token);r.json({ok:true});}catch(e){r.status(400).json({error:e instanceof Error?e.message:'作品已关闭。'});}});

const startingStickerSessions=new Set<string>();
mountStickerRoutes(app,{base:publicBase,
  privatePacks:async user=>Promise.all((await stickerStudio.list(user.id)).filter(p=>p.ready).map(p=>stickerStudio.publicPack(user.id,p.id))),
  privatePack:(user,id)=>stickerStudio.publicPack(user.id,id.slice(7)),
  resolvePack:async(user,id)=>(await stickerStudio.pack(user.id,id))?.pack,
  async start(user,sessionId,requestId,task){
  const session=getSession(sessionId,user.id);if(!session)throw Object.assign(new Error('会话不存在。'),{status:404});
  const previous=state.jobs.find(job=>job.ownerId===user.id&&job.stickerRequestId===requestId);
  if(previous){if(previous.sessionId!==sessionId||JSON.stringify(previous.stickerTask)!==JSON.stringify(task))throw Object.assign(new Error('重复请求的参数已变化，请重新提交。'),{status:409});return {...await publicState(user),stickerJobId:previous.id};}
  if(startingStickerSessions.has(session.id)||state.jobs.some(job=>job.sessionId===session.id&&isActiveJob(job)))throw Object.assign(new Error('当前会话已有任务，请等待完成或停止后再试。'),{status:409});
  startingStickerSessions.add(session.id);
  try {
    const prompt=task.dialogue
      ? '@动态表情套装 制作轻喵气泡短剧《'+task.title+'》\n'+task.captions.map((line,i)=>task.dialogue!.roles[task.dialogue!.speakers[i]]+'：'+line).join('\n')
      : '@动态表情套装 保存轻喵第2弹24套表情'+(task.makeVideo?'，同步制作24秒分享视频《'+task.title+'》。动作顺序：'+task.sceneIds.join('、')+'；短句：'+task.captions.join(' / ')+'；'+(task.bgm?'带音乐':'无配乐'):'，仅保存表情套装');
    const job=await enqueueAgentMessage(session,prompt,[],undefined,undefined,'create',undefined,task);job.stickerRequestId=requestId;
    await saveState();const response={...await publicState(user),stickerJobId:job.id};void processQueue();return response;
  }finally{startingStickerSessions.delete(session.id);}
}});
mountStickerStudioRoutes(app,{studio:stickerStudio,base:publicBase,
  active:(ownerId,projectId)=>state.jobs.some(j=>j.ownerId===ownerId&&(j.stickerGenerationTask?.projectId===projectId||j.stickerTask?.packId==='custom-'+projectId)&&isActiveJob(j)),
  removed:async(ownerId,projectId)=>{for(const a of state.artifacts.filter(a=>a.ownerId===ownerId&&a.kind==='sticker-pack'&&a.sticker?.packId==='custom-'+projectId))detachArtifact(state,ownerId,a.id);for(const s of state.sessions.filter(s=>s.ownerId===ownerId))if(s.toolWorkspace)s.toolWorkspace.nodes=s.toolWorkspace.nodes.filter(n=>n.sourceKind!=='sticker'||n.sourceId!==projectId);await saveState();},
  pricing:async()=>{const model=await getModelConfig('image');if(!model)return null;const p=await credits.imagePricing(model.modelId);return {...p,styleCandidates:p.pointsPerImage*2,selectedSamples:p.pointsPerImage*3,staticSamples:p.pointsPerImage*3,dynamicSamples:p.pointsPerImage*4,batch:p.pointsPerImage*21};},
  quote:async(user,task)=>{const model=await getModelConfig('image');if(!model)throw Error('图片模型尚未配置。');return credits.imageQuote(user.id,model.modelId,await stickerStudio.pendingImageIds(user.id,task));},
  version:async()=>{const entry=videoTemplates.find(item=>item.workflow==='sticker-pack');return entry?(await loadVideoTemplate(entry)).skillHash:undefined;},
  ready:async()=>{const model=await getModelConfig('image'),review=await getStickerReviewConfig();return Boolean(model?.enabled&&/^doubao-seedream-/.test(model.modelId)&&review?.enabled&&/^doubao-seed-2-1-/.test(review.modelId));},
  reference:async(user,sessionId,recipe)=>{
    const session=getSession(sessionId,user.id);if(!session||session.archivedAt)throw Object.assign(Error('会话不存在或已归档。'),{status:404});
    const source=state.media.find(item=>item.id===recipe.referenceMediaId&&owned(item,user.id)&&item.kind==='image');
    if(!source||!['image/png','image/jpeg','image/webp'].includes(source.mimeType))throw Error('请选择本账号的PNG、JPEG或WebP角色图片。');
    const file=path.join(mediaDir,source.id);await oss?.ensure(user.id,'media',source.id,file);const bytes=await readFile(file);
    if(bytes.length>20*1024*1024||!detectImage(bytes))throw Error('角色图片无效或超过20MB。');await transparentImageReference(bytes);
    return stateHash(bytes.toString('base64'));
  },
  start:async(user,projectId,task,pricingHash)=>{
    const project=await stickerStudio.load(user.id,projectId),session=getSession(project.sessionId,user.id);
    if(!session||session.archivedAt)throw Object.assign(Error('项目会话不存在或已归档，请重新创建。'),{status:404});
    const previous=state.jobs.find(job=>job.ownerId===user.id&&job.stickerGenerationTask?.projectId===projectId&&job.stickerGenerationTask.phase===task.phase);
    if(previous){if(JSON.stringify(previous.stickerGenerationTask)!==JSON.stringify(task))throw Object.assign(Error('此阶段已提交不同制作选项，请在完成后另行制作视频。'),{status:409});return {...await publicState(user),stickerJobId:previous.id};}
    if(startingStickerSessions.has(session.id)||state.jobs.some(job=>job.sessionId===session.id&&isActiveJob(job)))throw Object.assign(Error('当前会话已有任务，请稍后再试。'),{status:409});
    startingStickerSessions.add(session.id);
    let admission:string|undefined;
    try {
      const model=await getModelConfig('image');if(!model)throw Error('图片模型尚未配置。');
      const pending=await stickerStudio.pendingImageIds(user.id,task);await stickerStudio.assertCapacity(pending.length);admission=await credits.admitImages(user.id,model.modelId,pending,pricingHash);
      const pack=await loadStickerPack(),story=task.phase==='batch'?{...defaultStickerTask(pack),packId:'custom-'+projectId,title:project.recipe.name,makeVideo:task.makeVideo,bgm:task.bgm}:undefined;
      const job=await enqueueAgentMessage(session,'@动态表情套装 '+(task.phase==='styles'?'参考轻喵24张表情，为我的角色制作两种候选画风，等待我点选。':task.phase==='samples'?'为新角色生成3个样张，等待确认。':'使用已确认样张生成24套'+(project.recipe.mode==='static'?'静态':'动态')+'表情。'),[project.recipe.referenceMediaId],undefined,undefined,'create',undefined,story,admission);
      job.stickerGenerationTask=structuredClone(task);await saveState();const receipt={...await publicState(user),stickerJobId:job.id};void processQueue();return receipt;
    }catch(error){if(admission)await credits.releaseImages(admission);throw error;}finally{startingStickerSessions.delete(session.id);}
  },
});
app.get('/api/notifications/config',(q,r)=>r.json(notifications.configuration(userOf(q).id)));
app.get('/api/notifications',(q,r)=>r.json(notifications.list(userOf(q).id,Number(q.query.limit)||40)));
app.get('/api/notifications/:id',(q,r)=>{const notice=notifications.get(userOf(q).id,q.params.id);if(!notice)return r.status(404).json({error:'消息不存在。'});r.json(notice);});
app.post('/api/notifications/read',async(q,r)=>{const all=q.body?.all===true,ids=q.body?.ids||[];if(!Array.isArray(ids)||ids.length>200||ids.some(id=>typeof id!=='string'||id.length>100))return r.status(400).json({error:'消息列表无效。'});await notifications.read(userOf(q).id,ids,all);r.json(await publicState(userOf(q)));});
app.post('/api/notifications/read-session',async(q,r)=>{if(typeof q.body?.sessionId!=='string'||q.body.sessionId.length>100||typeof q.body?.cursor!=='string'||q.body.cursor.length>100)return r.status(400).json({error:'会话消息标识无效。'});await notifications.readSession(userOf(q).id,q.body.sessionId,q.body.cursor);r.json(notifications.list(userOf(q).id));});
app.post('/api/notifications/subscribe',async(q,r)=>{const ids=q.body?.accepted;if(!Array.isArray(ids)||ids.length>3||ids.some(id=>typeof id!=='string')||typeof q.body?.requestId!=='string')return r.status(400).json({error:'订阅回执无效。'});try{await notifications.grant(userOf(q).id,q.body.requestId,ids);r.json(notifications.configuration(userOf(q).id));}catch{r.status(400).json({error:'订阅回执无效或当前服务尚未配置。'});}});
app.post('/api/notifications/disable',async(q,r)=>{await notifications.disable(userOf(q).id);r.json(notifications.configuration(userOf(q).id));});
app.post('/api/notifications/presence',(q,r)=>{if(typeof q.body?.foreground!=='boolean'||typeof q.body?.device!=='string')return r.status(400).json({error:'在线状态无效。'});try{notifications.presence(userOf(q).id,q.body.device,q.body.sequence,q.body.foreground);r.json({ok:true});void notifications.flush().catch(()=>{});}catch{r.status(400).json({error:'在线状态无效。'});}});
await mountAccountAvatar(app, dataDir, publicBase, auth.setAvatar);
mountCreditRoutes(app, credits);
mountExtensionRoutes(app, extensions, { sessions: () => state.sessions, jobs: () => state.jobs, save: saveState, publicState, activate: async(user,session) => { (await profileOf(user)).activeSessionId = session.id; } });
app.get('/api/creative/capabilities',async(_q,r)=>{const e=await defoldEnvironment();r.json({nodeKinds:['canvas','animation','game'],engines:[{id:'defold',available:e.available,version:e.version,setup:e.available?undefined:e.setup}],editing:['create','read','update','delete','search','history'],modelSelfCheck:true,effectLibraries:[await pixelfxLibrary()]});});
app.get('/api/creative/effects',async(q,r)=>{try{r.json(await findPixelEffects(String(q.query.query||''),Math.min(12,Math.max(1,Number(q.query.limit)||6))));}catch(e){r.status(400).json({error:e instanceof Error?e.message:'特效检索失败。'});}});
app.get('/api/artifacts/:id/play',(q,r)=>{const a=state.artifacts.find(a=>a.id===q.params.id&&owned(a,userOf(q).id)&&a.kind==='game');if(!a)return r.status(404).json({error:'游戏不存在。'});r.json({url:creativePreviews.issue(path.join(exportDir,`${a.id}-game`),'index.html',a.creative?.artifactHash)});});
app.get('/api/templates',async(request,response)=>{const templates=videoTemplates.map(publicTemplate);response.json({templates:request.query.surface==='tools'?(await import('./toolCatalog')).toolCatalog(templates):templates});});
mountVoiceInputRoutes(app, tmpDir, undefined, credits);
mountAvatarRoutes(app,{
  media:()=>state.media,mediaDir,tmpDir,save:saveState,publicState,
  settings:async user=>(await profileOf(user)).settings,session:getSession,
  async generate(session,source){
    const busy=state.jobs.find(j=>j.ownerId===session.ownerId&&j.kind==='avatar'&&j.avatarSourceId===source.id&&['queued','running','stopping'].includes(j.status));
    if(busy)return;
    const creditTaskId = await credits.admit(session.ownerId!);
    const timestamp=now(),message:ChatMessage={id:randomUUID(),role:'user',text:`为「${source.name}」生成透明作者动画`,createdAt:timestamp,attachmentIds:[source.id]};
    const job:Job={id:randomUUID(),ownerId:session.ownerId,sessionId:session.id,messageId:message.id,kind:'avatar',avatarSourceId:source.id,status:'queued',createdAt:timestamp,updatedAt:timestamp,progress:0};
    job.creditTaskId = creditTaskId;
    message.jobId=job.id;session.messages.push(message);state.jobs.push(job);session.updatedAt=timestamp;
  },process:()=>void processQueue(),
});
const upload = multer({ storage: multer.diskStorage({ destination: tmpDir, filename: (_request, _file, done) => done(null, randomUUID()) }), limits: { fileSize: MAX_MEDIA_UPLOAD_BYTES, files: 6 }, fileFilter: (_request, file, done) => done(null, file.mimetype === 'application/octet-stream' || file.mimetype.startsWith('video/') || file.mimetype.startsWith('image/') || file.mimetype.startsWith('audio/')) });
function musicErrorResponse(response: Response, error: unknown) {
  if (error instanceof MusicSourceError) {
    const clientError = error.code.startsWith('INVALID_');
    response.status(clientError ? 400 : 502).json({ error: error.message, code: error.code, source: error.source, ...(error.upstreamStatus ? { upstreamStatus: error.upstreamStatus } : {}) });
    return;
  }
  response.status(502).json({ error: error instanceof Error ? error.message : '音乐站点请求失败。', code: 'UPSTREAM_REQUEST_FAILED' });
}
app.post('/api/music/search', async (request, response) => {
  const source = request.body?.source;
  try {
    if (source === 'pixabay') {
      if (request.body?.page !== undefined && Number(request.body.page) !== 1) return response.status(400).json({ error: 'Pixabay 当前搜索页只支持第 1 页。', code: 'INVALID_PAGE' });
      return response.json(await searchPixabayMusic(request.body?.query));
    }
    if (source === '24bit') return response.json(await search24bitMusic(request.body?.query, request.body?.page));
    return response.status(400).json({ error: 'source 仅支持 pixabay 或 24bit。', code: 'INVALID_SOURCE' });
  } catch (error) { musicErrorResponse(response, error); }
});
app.post('/api/music/pixabay/detail', async (request, response) => {
  try { response.json(await getPixabayTrackDetail(request.body?.detailUrl)); }
  catch (error) { musicErrorResponse(response, error); }
});
app.post('/api/music/pixabay/download', async (request, response) => {
  try {
    const url = typeof request.body?.url === 'string' ? pixabayAudioUrl(request.body.url) : null;
    if (!url) return response.status(400).json({ error: '只支持 Pixabay 官方 CDN 音乐 MP3 地址。', code: 'INVALID_TRACK_URL' });
    const file = await downloadPixabayAudio(url);
    response.type('audio/mpeg').attachment(file.name).send(file.bytes);
  } catch (error) { musicErrorResponse(response, error); }
});
app.post('/api/music/24bit/download', async (request, response) => {
  try {
    const file = await download24bitAudio(request.body?.track, request.body?.audioUrl, request.body?.detailUrl);
    response.type(file.mimeType).attachment(file.name).send(file.bytes);
  } catch (error) { musicErrorResponse(response, error); }
});
const scheduledTasks = await createScheduledTasks(path.join(dataDir, 'scheduled-tasks.json'), async task => {
  const profile = state.profiles[task.ownerId];
  if (!profile) throw new Error('账号信息不可用，请重新登录后创建任务。');
  const session: Session = { ...newSession(profile.settings.defaultModelId), ownerId: task.ownerId, mode: task.interaction === 'chat' ? 'chat' : 'work', title: task.title };
  const job = await enqueueAgentMessage(session, task.prompt, [], undefined, undefined, task.interaction);
  await saveState(); void processQueue();
  return { sessionId: session.id, jobId: job.id };
});
mountScheduledTasks(app, scheduledTasks, (id, ownerId) => state.jobs.find(j => j.id === id && j.ownerId === ownerId)?.status || 'unavailable');
const scheduleTimer = setInterval(() => { scheduledTasks.tick().catch(error => console.error('scheduled-tasks.tick:', error.message)); }, 15000);
scheduleTimer.unref();
app.get('/api/state', async (request, response) => response.json(await publicState(userOf(request))));
mountLifecycleRoutes(app,{canvas:async(u,w)=>saveAccountCanvas(await profileOf(u),w),state:()=>state,save:saveState,snapshot:publicState,stickerOwner:(ownerId,id)=>stickerStudio.load(ownerId,id)});
mountMediaFolders(app,{state:()=>state,save:saveState,snapshot:publicState});
mountCreativeNotes(app,{state:()=>state,save:saveState});
mountMvRecreation(app,{validSession:(u,id)=>Boolean(getSession(id,u.id)),quote:async(u,input,sources)=>{
 const session=getSession(input.sessionId,u.id),vision=await getModelConfig('understanding'),text=await getModelConfig('text',session?.modelId);if(!vision||!text)throw Error('请先配置画面与音频理解模型、文本模型。');
 const vp=await credits.price(vision.modelId),tp=await credits.price(text.modelId),wallet=await credits.snapshot(u.id),points=estimateMvCredits(sources,input.duration,vp,tp,!input.deliveryProfile);let affordableSeconds=0;
 if(input.deliveryProfile)affordableSeconds=points<=wallet.balance?input.duration:0;
 else for(let seconds=5;seconds<=Math.min(600,state.media.find(m=>m.id===input.audioId&&m.ownerId===u.id)?.duration||0);seconds++)if(estimateMvCredits(sources,seconds,vp,tp)<=wallet.balance)affordableSeconds=seconds;
 return {points,balance:wallet.balance,pricingHash:mvTemplatePriceHash(vp,tp),affordableSeconds,sourceCount:sources.length,estimated:true};
},removeCache:async p=>{const base=path.resolve(dataDir,'mv-recreations'),target=path.resolve(base,p.id);if(path.dirname(target)!==base||!/^[a-f0-9-]{36}$/.test(p.id))throw Error('Invalid cache path');await rm(target,{recursive:true,force:true});},state:()=>state,save:saveState,snapshot:publicState,kick:()=>{void processQueue();},session:async user=>{const profile=await profileOf(user),s={...newSession(profile.settings.defaultModelId),ownerId:user.id,mode:'work' as const,title:'MV复刻项目'};state.sessions.unshift(s);return s.id;},start:async(user,p,phase)=>{const s=getSession(p.sessionId,user.id);if(!s)throw Error('项目会话已删除。');const job=await enqueueAgentMessage(s,'MV复刻「'+p.name+'」 · '+phase,[],undefined,undefined,'create');job.mvTask={projectId:p.id,phase};if(phase==='produce')job.clientRequestId=p.createdFromRequestId;if(p.canvasPosition)job.toolPlacement=p.canvasPosition;}});
mountToolBatchRoutes(app,{state:()=>state,templates:()=>videoTemplates.map(publicTemplate),save:saveState,snapshot:publicState,kick:()=>{void processQueue();},
 stop:(user,id)=>{const session=getSession(id,user.id);if(!session)return;for(const job of jobRunner.stopSession(state.jobs,user.id,id,now()))if(job.status==='cancelled')addReply(session,job,'已停止运行。');},
 start:async(user,batch,index)=>{
   const entry=videoTemplates.find(t=>t.id===batch.templateId&&t.workflow!=='sticker-pack'&&t.workflow!=='defold-game');if(!entry)throw Error('视频模板已不可用。');
   if(batch.attachmentIds.some(id=>!state.media.some(m=>m.id===id&&owned(m,user.id))))throw Error('素材已删除，请重新选择。');
   const requestId='batch_'+batch.id+'_'+index;let session=state.sessions.find(s=>s.ownerId===user.id&&s.toolBatchId===batch.id&&s.id===batch.items[index].sessionId);
   if(!session){const profile=await profileOf(user),first=state.sessions.find(s=>s.id===batch.items[0]?.sessionId),position={x:Math.min(1e9,batch.position.x+index%3*180),y:Math.min(1e9,batch.position.y+Math.floor(index/3)*220)};session={...newSession(first?.modelId??profile.settings.defaultModelId),ownerId:user.id,mode:'work',toolBatchId:batch.id,title:batch.items[index].topic.slice(0,40),toolWorkspace:{version:1,category:'video',templateId:entry.id,draft:'',attachmentIds:[...batch.attachmentIds],nodes:[],camera:{x:position.x-16,y:position.y-16,zoom:1},nextPosition:position,includeHistory:false,updatedAt:now()}};state.sessions.unshift(session);batch.items[index].sessionId=session.id;await saveState();}
   const previous=state.jobs.find(j=>j.ownerId===user.id&&j.sessionId===session!.id&&j.clientRequestId===requestId);if(previous)return {sessionId:session.id,jobId:previous.id};
   const topic=batch.items[index].topic,prompt=toolPrompt(publicTemplate(entry)).replace(/【填写】/g,topic)+'\n本条主题：'+topic+'。只制作本条独立视频，创意细节根据主题补齐，按原模板查证事实并执行技术检查；不要等待其他主题或逐条追问。';
   const job=await enqueueAgentMessage(session,prompt,batch.attachmentIds,undefined,undefined,'create');job.clientRequestId=requestId;job.toolPlacement=session.toolWorkspace!.nextPosition;return {sessionId:session.id,jobId:job.id};
 }
});
app.post('/api/sessions', async (request, response) => {
  const user = userOf(request), profile = await profileOf(user);
  const mode = request.body?.mode === 'chat' ? 'chat' : 'work';
  const excluded=request.body?.excludeSessionIds||[];
  if(!Array.isArray(excluded)||excluded.length>64||excluded.some(id=>typeof id!=='string'||id.length>100))return response.status(400).json({error:'待发送会话列表无效。'});
  let session = request.body?.reuseEmpty ? reusableDraft(state.sessions.filter(s=>!excluded.includes(s.id)), user.id, mode) : undefined;
  if (session) session.mode = mode;
  if (!session) { session = { ...newSession(profile.settings.defaultModelId), ownerId: user.id, mode }; state.sessions.unshift(session); }
  profile.activeSessionId = session.id;
  await saveState(); response.json(await publicState(user));
});
app.patch('/api/sessions/:id/archive', async (request, response) => {
  const user = userOf(request), session = getSession(request.params.id, user.id);
  if (!session) return response.status(404).json({ error: '对话不存在。' });
  if (typeof request.body?.archived !== 'boolean') return response.status(400).json({ error: '归档状态无效。' });
  if (state.jobs.some(j => j.sessionId === session.id && isActiveJob(j))) return response.status(409).json({ error: '请先停止或等待当前任务完成。' });
  session.archivedAt = request.body.archived ? now() : null;
  if (session.archivedAt) await replaceActiveSession(user, session);
  await saveState(); response.json(await publicState(user));
});
async function replaceActiveSession(user: PublicUser, removed: Session) {
  const profile = await profileOf(user);
  if (profile.activeSessionId !== removed.id) return;
  let replacement = state.sessions.find(s => owned(s, user.id) && s.id !== removed.id && !s.archivedAt);
  if (!replacement) { replacement = { ...newSession(profile.settings.defaultModelId), ownerId: user.id, mode: removed.mode || 'work' }; state.sessions.unshift(replacement); }
  profile.activeSessionId = replacement.id;
}
app.delete('/api/sessions/:id', async (request, response) => {
  const user = userOf(request), session = getSession(request.params.id, user.id);
  if (!session) return response.status(404).json({ error: '对话不存在。' });
  if (state.jobs.some(j => j.sessionId === session.id && isActiveJob(j))) return response.status(409).json({ error: '请先停止或等待当前任务完成。' });
  await replaceActiveSession(user, session);
  state.sessions = state.sessions.filter(s => s !== session);
  delete state.narrationBySession[session.id]; delete state.bgmBySession[session.id];
  await saveState(); response.json(await publicState(user));
});
app.post('/api/sessions/:id/activate', async (request, response) => { const user = userOf(request),session=getSession(request.params.id, user.id); if (!session) return response.status(404).json({ error: '对话不存在。' }); if(session.archivedAt)return response.status(409).json({error:'请先取消归档。'});(await profileOf(user)).activeSessionId = request.params.id; await saveState(); response.json(request.body?.receiptOnly?{activeSessionId:session.id}:await publicState(user)); });
app.patch('/api/sessions/:id/model', async (request, response) => {
  const user = userOf(request);
  const session = getSession(request.params.id, user.id);
  if (!session) return response.status(404).json({ error: '对话不存在。' });
  const id = request.body?.modelId;
  if (typeof id !== 'string' || !id || !(await getModelConfig('text', id))) return response.status(400).json({ error: '请选择已启用且配置了密钥的文本模型。' });
  session.modelId = id;
  session.updatedAt = now();
  await saveState();
  response.json(await publicState(user));
});
app.post('/api/sessions/:id/stop', async (request, response) => {
  const user = userOf(request);
  const session = getSession(request.params.id, user.id);
  if (!session) return response.status(404).json({ error: '对话不存在。' });
  const stopped = jobRunner.stopSession(state.jobs, user.id, session.id, now());
  for (const job of stopped) if (job.status === 'cancelled') addReply(session, job, '已停止运行。');
  if (stopped.length) session.updatedAt = now();
  await saveState();
  response.json(await publicState(user));
});
const submitChat=createChatSubmissions();
app.post('/api/chat', async (request, response) => {
  const user = userOf(request);
  const session = getSession(String(request.body?.sessionId || ''), user.id);
  if (!session) return response.status(404).json({ error: '对话不存在，请刷新后重试。' });
  if (session.archivedAt) return response.status(409).json({ error: '请先取消归档，再继续对话。' });
  const text = typeof request.body?.message === 'string' ? request.body.message.trim() : '';
  if(text.length>20000)return response.status(400).json({error:'单条消息不能超过20000字；更长的设定请上传Word或文本文件。'});
  if (!text) return response.status(400).json({ error: '请输入想让轻剪完成的内容。' });
  const attachments = Array.isArray(request.body?.attachmentIds) ? request.body.attachmentIds : [];
  if (attachments.length > MAX_CHAT_ATTACHMENTS || attachments.some((id: unknown) => typeof id !== 'string' || !state.media.some((item) => item.id === id && owned(item, user.id)))) return response.status(400).json({ error: '附件不存在或一次添加过多。' });
  if (request.body?.voiceTicket !== undefined && (typeof request.body.voiceTicket !== 'string' || request.body.voiceTicket.length > 100)) return response.status(400).json({ error: '语音指令凭证格式无效。' });
  const interaction = request.body?.interaction;
  if (interaction !== undefined && !['chat', 'explore', 'create'].includes(interaction)) return response.status(400).json({ error: '对话模式无效。' });
  const researchMode=request.body?.researchMode;
  if(researchMode!==undefined&&!['auto','off','web','deep'].includes(researchMode))return response.status(400).json({error:'联网模式无效。'});
  if(researchMode&&researchMode!=='auto'&&interaction!=='chat'&&interaction!=='explore')return response.status(400).json({error:'请在对话区选择联网或深度探索。'});
  if (interaction !== 'chat' && interaction !== 'explore') {
    try { resolveTemplateRequest(text, session, videoTemplates); }
    catch (error) { return response.status(400).json({ error: error instanceof Error ? error.message : '请选择有效的视频模板。' }); }
  }
  let position;try{position=canvasPoint(request.body?.position,true);}catch(e){return response.status(400).json({error:(e as Error).message});}
  const payload={text,attachments,interaction,researchMode,...(position?{position}:{})};
  try{const snapshot=await submitChat(state.jobs,user.id,session.id,request.body?.requestId,payload,async()=>{
    const job=await enqueueAgentMessage(session,text,attachments,request.body?.voiceTicket,undefined,interaction,researchMode);
    if(position)job.toolPlacement=position;
    if(request.body?.requestId){job.clientRequestId=request.body.requestId;job.clientRequestHash=createHash('sha256').update(JSON.stringify(payload)).digest('hex');}
    await saveState();return publicState(user);
  },()=>publicState(user));response.json(snapshot);void processQueue();}catch(e){response.status((e as any).status||400).json({error:e instanceof Error?e.message:'提交未完成，请重试。',...(e instanceof CreditError?{code:e.code}:{})});}
});
app.post('/api/media', upload.array('files', 6), async (request, response) => {
  const user = userOf(request);
  const files = (request.files || []) as Express.Multer.File[];
  if (!files.length) return response.status(400).json({ error: '请选择视频、图片或音频文件。' });
  const moved: string[] = [];
  const stored: string[] = [];
  const items: MediaItem[] = [];
  let staged = false;
  try {
    for (const file of files) {
      const originalName=files.length===1&&typeof request.body?.originalName==='string'?path.basename(request.body.originalName).slice(0,180):file.originalname;
      let doc:MediaItem['document'];let mimeType:string;
      if(/\.(?:docx|txt|md)$/i.test(originalName)){doc=documentText(await readFile(file.path),originalName);mimeType=/\.docx$/i.test(originalName)?DOCX_MIME:'text/plain';}
      else if(/\.doc$/i.test(originalName))throw Error('请将旧版.doc另存为.docx后上传。');
      else mimeType=await uploadMediaType(file.path,file.mimetype);
      let duration: number | undefined; let hasAudio: boolean | undefined; let kind: MediaItem['kind'];
      if (mimeType.startsWith('image/')) { const bytes=await readFile(file.path),detected = detectImage(bytes); if (!detected) throw new Error('图片格式仅支持 PNG、JPEG 或 WebP。');await transparentImageReference(bytes); mimeType = detected; }
      else if (mimeType.startsWith('video/')) { const probed = await probeVideo(file.path); duration = probed.duration; hasAudio = probed.hasAudio; }
      else if (mimeType.startsWith('audio/')) { if (!['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg'].includes(mimeType)) throw new Error('音频仅支持 MP3、WAV 或 OGG。'); duration = await probeAudio(file.path); }
      else if(!doc)throw new Error('支持视频、图片、音频及.docx/.txt/.md文档。');
      kind = doc?'document':mimeType.startsWith('video/') ? 'video' : mimeType.startsWith('audio/') ? 'audio' : 'image';
      const shots = kind === 'video' ? await detectShots(file.path, duration!, file.filename) : undefined;
      if (shots?.length) {
        for (const [index, shot] of shots.entries()) {
          const thumbnail = path.join(mediaDir, `${file.filename}-shot-${index}.jpg`);
          await runFFmpeg(['-hide_banner', '-loglevel', 'error', '-y', '-ss', String((shot.start + shot.end) / 2), '-i', file.path, '-frames:v', '1', '-vf', 'scale=320:-2', thumbnail], 30_000);
          moved.push(thumbnail);
        }
      }
      const target = path.join(mediaDir, file.filename); await rename(file.path, target); moved.push(target);
      await oss?.put(user.id, 'media', file.filename, target, mimeType);
      if (oss) stored.push(file.filename);
      if (shots?.length) {
        for (const [index] of shots.entries()) {
          await oss?.put(user.id, 'shots', `${file.filename}-${index}`, path.join(mediaDir, `${file.filename}-shot-${index}.jpg`), 'image/jpeg');
          if (oss) stored.push(`shots/${file.filename}-${index}`);
        }
      }
      items.push({ id: file.filename, ownerId: user.id, name: shortName(originalName), mimeType, kind, ...(doc?{document:doc}:{}), ...(duration ? { duration } : {}), ...(hasAudio !== undefined ? { hasAudio } : {}), ...(shots ? { shots } : {}), url: `/api/media/${file.filename}`, createdAt: now(), origin: 'upload' });
    }
    state.media.push(...items);
    staged = true;
    await saveState();
  } catch (error) {
    if (staged) {
      const uploadedIds = new Set(items.map(item => item.id));
      state.media = state.media.filter(item => !uploadedIds.has(item.id));
      // A concurrent save may already have captured the tentative records.
      // Queue the rollback snapshot, preserving the original storage error.
      await persistState().catch(() => undefined);
    }
    await Promise.all([...files.map((file) => file.path), ...moved].map((file) => rm(file, { force: true })));
    if (oss) await Promise.allSettled(stored.map((id) => id.startsWith('shots/') ? oss.remove(user.id, 'shots', id.slice(6)) : oss.remove(user.id, 'media', id)));
    response.status(400).json({ error: error instanceof Error ? error.message : '素材解析或存储失败。' });
    return;
  }
  // Response-building errors after commit must not delete persisted media.
  response.json({ ...await publicState(user), uploadedMediaIds: items.map(item => item.id) });
});
app.post('/api/media/:id/analyze', async (request, response) => {
  const user = userOf(request); const item = state.media.find((m) => m.id === request.params.id && owned(m, user.id));
  const session = getSession(String(request.body?.sessionId || ''), user.id);
  if (!item || !session) return response.status(404).json({ error: '素材或会话不存在。' });
  if (!['audio','video'].includes(item.kind)) return response.status(400).json({ error: '请选择音频或视频素材。' });
  const busy = state.jobs.find((j) => j.ownerId === user.id && j.kind === 'understanding' && ['queued','running'].includes(j.status) && state.sessions.some((s) => s.messages.some((m) => m.jobId === j.id && m.attachmentIds?.includes(item.id))));
  if (busy) return response.status(202).json(await publicState(user));
  const creditTaskId = await credits.admit(user.id);
  const timestamp = now(); const id = randomUUID();
  const message: ChatMessage = { id, role: 'user', text: `转写「${item.name}」的原声音频`, createdAt: timestamp, attachmentIds: [item.id] };
  const job: Job = { id: randomUUID(), ownerId: user.id, sessionId: session.id, messageId: id, kind: 'understanding', status: 'queued', createdAt: timestamp, updatedAt: timestamp, progress: 0 };
  job.creditTaskId = creditTaskId;
  message.jobId = job.id; session.messages.push(message); session.updatedAt = timestamp; state.jobs.push(job);
  await saveState(); response.status(202).json(await publicState(user)); void processQueue();
});
async function startFilmTask(user:PublicUser,source:MediaItem,session:Session,task:FilmTask){
  const busy=state.jobs.find(j=>j.ownerId===user.id&&['queued','running','stopping'].includes(j.status)&&j.filmTask?.sourceId===source.id&&j.filmTask.action===task.action&&(task.action==='analyze'||j.filmTask.action==='archive'&&j.filmTask.shotId===task.shotId));
  if(busy)return busy;
  const creditTaskId=task.action==='analyze'?await credits.admit(user.id):undefined;
  const timestamp=now(),message:ChatMessage={id:randomUUID(),role:'user',text:task.action==='analyze'?'拉片分析「'+source.name+'」，整理可复用镜头':'归档「'+source.name+'」的原片镜头',createdAt:timestamp,attachmentIds:[source.id]};
  const job:Job={id:randomUUID(),ownerId:user.id,sessionId:session.id,messageId:message.id,kind:'understanding',interaction:'create',filmTask:task,status:'queued',createdAt:timestamp,updatedAt:timestamp,progress:0,creditTaskId};
  message.jobId=job.id;if(!session.messages.length)session.title=(task.action==='analyze'?'拉片 · ':'镜头归档 · ')+source.name;session.messages.push(message);session.updatedAt=timestamp;state.jobs.push(job);return job;
}
app.post('/api/media/:id/film',async(q,r)=>{
  const user=userOf(q),source=state.media.find(m=>m.id===q.params.id&&owned(m,user.id)),session=getSession(String(q.body?.sessionId||''),user.id);
  if(!source||source.kind!=='video'||!source.duration||!session)return r.status(404).json({error:'原片或工作会话不存在。'});
  if(session.archivedAt||session.mode==='chat')return r.status(409).json({error:'请在未归档的工作会话中开始拉片。'});
  if(!await getModelConfig('understanding'))return r.status(503).json({error:'画面理解模型尚未配置。'});
  await startFilmTask(user,source,session,{action:'analyze',sourceId:source.id});await saveState();r.status(202).json(await publicState(user));void processQueue();
});
app.get('/api/media/:id/film',async(q,r)=>{
  const source=state.media.find(m=>m.id===q.params.id&&owned(m,userOf(q).id));if(!source)return r.status(404).json({error:'原片不存在。'});
  const report=await readFilmReport(path.join(dataDir,'film-analysis'),source);r.json({report:report?{...report,shots:report.shots.map(s=>({...s,thumbnailUrl:publicUrl('/api/media/'+source.id+'/film/frames/'+s.index)+'?revision='+report.id}))}:null});
});
app.get('/api/media/:id/film/frames/:index',async(q,r)=>{
  const source=state.media.find(m=>m.id===q.params.id&&owned(m,userOf(q).id));if(!source?.filmAnalysis||!/^\d+$/.test(q.params.index))return r.status(404).json({error:'镜头封面不存在。'});
  if(q.query.revision&&q.query.revision!==source.filmAnalysis.id)return r.status(410).json({error:'原片分析已更新，请刷新。'});
  const report=await readFilmReport(path.join(dataDir,'film-analysis'),source),shot=report?.shots.find(s=>s.index===Number(q.params.index));if(!shot)return r.status(404).json({error:'镜头不存在。'});
  r.set('Cache-Control','private, no-store').type('image/jpeg').sendFile(path.join(filmDirectory(path.join(dataDir,'film-analysis'),source.id,report!.id),shot.id+'-1.jpg'));
});
app.post('/api/media/:id/film/archive',async(q,r)=>{
  const user=userOf(q),source=state.media.find(m=>m.id===q.params.id&&owned(m,user.id)),session=getSession(String(q.body?.sessionId||''),user.id);
  if(!source||!session)return r.status(404).json({error:'原片或工作会话不存在。'});
  if(session.archivedAt||session.mode==='chat')return r.status(409).json({error:'请在未归档的工作会话中归档。'});
  if(typeof q.body?.shotId!=='string'||!/^shot-\d+$/.test(q.body.shotId)||q.body.name!==undefined&&(typeof q.body.name!=='string'||q.body.name.trim().length>80)||q.body.tags!==undefined&&(!Array.isArray(q.body.tags)||q.body.tags.length>12||q.body.tags.some((v:unknown)=>typeof v!=='string'||!v.trim()||v.length>60)))return r.status(400).json({error:'镜头名称或标签无效。'});
  const report=await readFilmReport(path.join(dataDir,'film-analysis'),source);if(!report)return r.status(409).json({error:'请先分析原片。'});
  if(q.body.reportId!==report.id)return r.status(409).json({error:'拉片记录已更新，请重新选择镜头。'});
  try{reusableShot(report,source,q.body.shotId);}catch{return r.status(400).json({error:'请选择已完成分析的有效镜头。'});}
  await startFilmTask(user,source,session,{action:'archive',sourceId:source.id,reportId:report.id,shotId:q.body.shotId,targetId:randomUUID(),name:q.body.name?.trim()||undefined,tags:q.body.tags});await saveState();r.status(202).json(await publicState(user));void processQueue();
});
app.patch('/api/media/:id/collection',async(q,r)=>{
  const item=state.media.find(m=>m.id===q.params.id&&owned(m,userOf(q).id));if(!item)return r.status(404).json({error:'素材不存在。'});
  if(!['library','production'].includes(q.body?.collection))return r.status(400).json({error:'归档位置无效。'});
  item.libraryCollection=q.body.collection;await saveState();r.json(await publicState(userOf(q)));
});
app.get('/api/media/:id/transcript', async (request, response) => {
  const item = state.media.find((m) => m.id === request.params.id && owned(m, userOf(request).id));
  if (!item?.analysis) return response.status(404).json({ error: '逐字稿尚未完成，请先分析素材。' });
  response.attachment(`${shortName(item.name)}-transcript.json`).json(item.analysis);
});
app.delete('/api/media/:id', async (request, response) => {
  const user = userOf(request);
  const item = state.media.find((media) => media.id === request.params.id && owned(media, user.id));
  if (!item) return response.status(404).json({ error: '素材不存在。' });
  if(state.jobs.some(j=>j.ownerId===user.id&&isActiveJob(j)&&((j.mvTask&&(state.mvRecreations||[]).some(p=>p.id===j.mvTask!.projectId&&[p.referenceId,p.audioId,...p.sourceIds].includes(item.id)))||j.authorAvatarId===item.id||j.filmTask?.sourceId===item.id||state.bgmBySession[j.sessionId]===item.id||state.sessions.some(s=>s.ownerId===user.id&&s.id===j.sessionId&&(s.messages.some(m=>m.attachmentIds?.includes(item.id))||s.plan?.clips.some(c=>c.sourceId===item.id)||s.plan?.coverMediaId===item.id)))))return response.status(409).json({error:'素材正在任务中使用，请先停止或等待任务完成。'});
  state.media = state.media.filter((media) => media.id !== item.id);
  detachNoteMedia(state.creativeNotes||[],user.id,item.id);
  for(const session of state.sessions.filter(s=>owned(s,user.id))){for(const m of session.messages)m.attachmentIds=(m.attachmentIds||[]).filter(id=>id!==item.id);if(session.toolWorkspace){session.toolWorkspace.attachmentIds=session.toolWorkspace.attachmentIds.filter(id=>id!==item.id);session.toolWorkspace.nodes=session.toolWorkspace.nodes.filter(n=>n.sourceKind!=='media'||n.sourceId!==item.id);}}
  const profile=await profileOf(user);
  if(profile.settings.authorAvatarId===item.id)profile.settings.authorAvatarId=null;
  for (const session of state.sessions) if (owned(session, user.id) && (session.plan?.clips.some((clip) => clip.sourceId === item.id) || session.plan?.coverMediaId === item.id)) session.plan = null;
  for (const artifact of state.artifacts) if (owned(artifact, user.id) && artifact.mediaId === item.id) artifact.mediaId = undefined;
  await saveState(); await rm(path.join(mediaDir, item.id), { force: true }); await audioUnderstanding.remove(item.id);
  await rm(path.join(mediaDir, `${item.id}-preview.jpg`), { force: true });
    if(/^[\w-]{1,128}$/.test(item.id))await removeFilmData(path.join(dataDir,'film-analysis'),item.id);
  try { await oss?.remove(user.id, 'media', item.id); } catch { console.error('OSS media cleanup failed for', item.id); }
  for (const [index] of (item.shots || []).entries()) {
    await rm(path.join(mediaDir, `${item.id}-shot-${index}.jpg`), { force: true });
    try { await oss?.remove(user.id, 'shots', `${item.id}-${index}`); } catch { console.error('OSS shot cleanup failed for', item.id, index); }
  }
  response.json(await publicState(user));
});
const imagePreviews = new Map<string, Promise<void>>();
app.get('/api/media/:id/thumbnail', async (request, response) => {
  const user = userOf(request);
  const item = state.media.find(media => media.id === request.params.id && ['image','video'].includes(media.kind) && owned(media, user.id));
  if (!item) return response.status(404).json({ error: '素材不存在。' });
  const target = path.join(mediaDir, `${item.id}-preview.jpg`);
  try {
    if (!existsSync(target)) {
      let pending = imagePreviews.get(item.id);
      if (!pending) {
        pending = (async () => {
          const source = path.join(mediaDir, item.id), tmp = path.join(mediaDir, `${item.id}-preview-${randomUUID()}.jpg`);
          try {
            const remote=!existsSync(source)?await oss?.signedReadUrl(user.id,'media',item.id):undefined;
            if (!remote&&!existsSync(source)) throw Object.assign(new Error('素材文件不存在。'), { code: 'ENOENT' });
            await runFFmpeg(['-hide_banner', '-loglevel', 'error', '-y', ...(item.kind==='video'?['-ss',String(Math.min(1,(item.duration||1)/2))]:[]), '-i', remote||source, '-frames:v', '1', '-vf', 'scale=320:320:force_original_aspect_ratio=decrease', '-q:v', '4', tmp], 30_000);
            if (!state.media.some(media => media.id === item.id && owned(media, user.id))) throw new Error('素材已删除。');
            await rename(tmp, target);
          } finally { await rm(tmp, { force: true }); }
        })();
        imagePreviews.set(item.id, pending);
        const done = () => { if (imagePreviews.get(item.id) === pending) imagePreviews.delete(item.id); };
        pending.then(done, done);
      }
      await pending;
    }
    response.set('Cache-Control', 'private, no-store').type('image/jpeg').sendFile(target);
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
    response.status(missing ? 404 : 502).json({ error: missing ? '素材文件不存在。' : '缩略图暂时无法生成，请重试。' });
  }
});
app.get('/api/media/:id', async (request, response) => {
  const item = state.media.find((media) => media.id === request.params.id && owned(media, userOf(request).id));
  if (!item) return response.status(404).json({ error: '素材不存在。' });
  const file = path.join(mediaDir, item.id);
  try { await oss?.ensure(userOf(request).id, 'media', item.id, file); response.type(item.mimeType).sendFile(file); }
  catch { response.status(502).json({ error: '素材暂时无法从对象存储读取。' }); }
});
app.get('/api/media/:id/shots/:index', async (request, response) => {
  const item = state.media.find((media) => media.id === request.params.id && media.kind === 'video' && owned(media, userOf(request).id));
  const index = Number(request.params.index);
  if (!item?.shots?.[index] || !Number.isInteger(index)) return response.status(404).json({ error: '镜头不存在。' });
  const shot = item.shots[index];
  const thumbnail = path.join(mediaDir, `${item.id}-shot-${index}.jpg`);
  try {
    if (oss && await oss.exists(userOf(request).id, 'shots', `${item.id}-${index}`)) await oss.ensure(userOf(request).id, 'shots', `${item.id}-${index}`, thumbnail);
    else {
      await oss?.ensure(userOf(request).id, 'media', item.id, path.join(mediaDir, item.id));
      await runFFmpeg(['-hide_banner', '-loglevel', 'error', '-y', '-ss', String((shot.start + shot.end) / 2), '-i', path.join(mediaDir, item.id), '-frames:v', '1', '-vf', 'scale=320:-2', thumbnail], 30_000);
      await oss?.put(userOf(request).id, 'shots', `${item.id}-${index}`, thumbnail, 'image/jpeg');
    }
    response.type('image/jpeg').sendFile(thumbnail);
  } catch { response.status(500).json({ error: '缩略图生成失败。' }); }
});
app.get('/api/jobs/:id', (request, response) => { const job = state.jobs.find((item) => item.id === request.params.id && owned(item, userOf(request).id)); if (!job) return response.status(404).json({ error: '任务不存在。' }); response.json(publicJob(job)); });
app.get('/api/jobs/:id/attempts/:attemptId', (request, response) => {
  const job = state.jobs.find(item => item.id === request.params.id && owned(item, userOf(request).id));
  const attempt = job?.attempts?.find(item => item.id === request.params.attemptId);
  if (!attempt) return response.status(404).json({ error: '本次执行记录不存在。' });
  response.json({ attempt });
});
app.get('/api/jobs/:id/runtime',async(request,response)=>{
  const job=state.jobs.find(j=>j.id===request.params.id&&owned(j,userOf(request).id));
  if(!job)return response.status(404).json({error:'任务不存在。'});
  try{const run=JSON.parse(await readFile(path.join(dataDir,'agent-runs',job.id,'run.json'),'utf8'));const effects=job.taskSpec?await readFile(path.join(dataDir,'agent-effects',job.taskSpec.id,'effects.json'),'utf8').then(JSON.parse,()=>null):null;response.json({taskSpec:job.taskSpec,contractHash:run.contractHash,environmentHash:run.environmentHash,plan:run.plan,checkpoints:run.checkpoints,budget:{calls:run.calls,deadlineAt:run.deadlineAt,spentPoints:(run.spentMicros||0)/1000000,usageUnknown:Boolean(run.usageUnknown)},actions:(effects?.actions||run.actions).map(({result:_result,...a}:any)=>a),evidence:run.evidence});}
  catch(error){response.status((error as NodeJS.ErrnoException).code==='ENOENT'?404:500).json({error:'任务执行记录暂不可用。'});}
});
app.post('/api/jobs/:id/retry', async (request, response) => {
  const user = userOf(request);
  const job = state.jobs.find((item) => item.id === request.params.id && owned(item, user.id));
  if (!job) return response.status(404).json({ error: '任务不存在。' });
  const retrySession = getSession(job.sessionId, user.id);
  if (!retrySession || retrySession.archivedAt) return response.status(409).json({ error: '对话已删除或归档，请先恢复可用对话。' });
  if(job.cancelReason==='superseded')return response.status(409).json({error:'此任务已被后续要求替代，请继续最新任务，不能重试旧版本。'});
  const candidate=state.artifacts.find(a=>a.id===job.artifactId&&owned(a,user.id));
  const needsLessonRepair=job.status==='succeeded'&&candidate?.plan?.lesson&&candidate.review?.status==='needs-review';
  const resumeSticker=job.status==='cancelled'&&Boolean(job.stickerGenerationTask);
  const resumeBatch=job.status==='cancelled'&&Boolean(retrySession.toolBatchId||job.mvTask);
  if (job.status !== 'failed'&&!needsLessonRepair&&!resumeSticker&&!resumeBatch) return response.status(409).json({ error: '只有失败任务、已停止的表情或批量任务、未通过审查的教学成片可以继续。' });
  if(job.stickerGenerationTask){
    if(job.failure&&(JSON.stringify(job.failure).includes('STICKER_REFERENCE_UNSUITABLE')||JSON.stringify(job.failure).includes('InputImageSensitiveContentDetected')))return response.status(409).json({error:jobFailureMessage(job.failure,job.stage),code:'STICKER_REPLACE_REFERENCE'});
    try{await stickerStudio.load(user.id,job.stickerGenerationTask.projectId);}catch{return response.status(409).json({error:'旧项目记录不可用，请在表情工坊点击“调整设定”后重新提交。',code:'STICKER_TEMPLATE_UPDATED'});}
    const model=await getModelConfig('image');if(!model)throw Error('图片模型尚未配置。');
    const pending=await stickerStudio.pendingImageIds(user.id,job.stickerGenerationTask);await stickerStudio.assertCapacity(pending.length);job.creditTaskId=await credits.admitImages(user.id,model.modelId,pending,request.body?.pricingHash);
  }else job.creditTaskId = await credits.admit(user.id);
  // An unavailable auditor has no content correction to make. Recheck the
  // existing artifact instead of restarting today's research and rendering.
  if(needsLessonRepair&&candidate?.review)job.kind=reviewNeedsContentRepair(candidate.review)?'export':'review';
  job.status = 'queued'; job.stopRequestedAt=undefined;job.cancelledAt=undefined;job.cancelReason=undefined;job.error = undefined; job.progress = 0; job.updatedAt = now();
  const session = getSession(job.sessionId);
  if(session){session.messages=session.messages.filter(m=>!(m.role==='assistant'&&m.jobId===job.id));job.capabilities=structuredClone(session.capabilities||defaultAgentCapabilities());}
  await saveState(); response.json(await publicState(user)); void processQueue();
});
function artifactFile(artifact: Artifact) { if (artifact.kind === 'video') return path.join(exportDir, `${artifact.id}.mp4`); const filename = state.artifactFiles[artifact.id]; return filename ? path.join(artifactDir, path.basename(filename)) : null; }
app.get('/api/artifacts/:id/edit-report', (request, response) => {
  const artifact = state.artifacts.find((item) => item.id === request.params.id && owned(item, userOf(request).id));
  if (!artifact?.plan) return response.status(404).json({ error: '剪辑记录不存在。' });
  response.setHeader('Content-Disposition', `attachment; filename=edit-report-${artifact.id}.json`);
  response.json({ artifactId: artifact.id, planHash: artifact.planHash, plan: artifact.plan, workflow: artifact.workflow, review: artifact.review });
});
app.get('/api/artifacts/:id/project',async(request,response)=>{
  const user=userOf(request),artifact=state.artifacts.find(a=>a.id===request.params.id&&owned(a,user.id));
  if(!artifact?.template&&!artifact?.creative)return response.status(404).json({error:'模板工程不存在。'});
  const file=path.join(exportDir,`${artifact.id}-project.zip`);
  try{await oss?.ensure(user.id,'artifacts',`${artifact.id}-project`,file);response.download(file,artifact.name.replace(/\.(mp4|zip)$/,'')+'-工程.zip');}
  catch{response.status(502).json({error:'模板工程暂时无法下载。'});}
});
app.get('/api/artifacts/:id/cover', async (request, response) => {
  const artifact = state.artifacts.find((item) => item.id === request.params.id && (item.kind === 'video'||item.kind==='game'||item.kind==='sticker-pack') && owned(item, userOf(request).id));
  if (!artifact?.coverMimeType) return response.status(404).json({ error: '封面不存在。' });
  const file = path.join(exportDir, `${artifact.id}-cover.${extFor(artifact.coverMimeType)}`);
  try { await oss?.ensure(userOf(request).id, 'covers', artifact.id, file); response.type(artifact.coverMimeType).sendFile(file); }
  catch { response.status(502).json({ error: '封面暂时无法读取。' }); }
});
app.get('/api/artifacts/:id', async (request, response) => { const artifact = state.artifacts.find((item) => item.id === request.params.id && owned(item, userOf(request).id)); const file = artifact && artifactFile(artifact); if (!artifact || !file) return response.status(404).json({ error: '产物不存在。' }); try { await oss?.ensure(userOf(request).id, artifact.kind === 'video' ? 'exports' : 'artifacts', artifact.id, file); response.sendFile(file); } catch { response.status(502).json({ error: '产物暂时无法读取。' }); } });
app.get('/api/download/:id', async (request, response) => { const artifact = state.artifacts.find((item) => item.id === request.params.id && owned(item, userOf(request).id)); const file = artifact && artifactFile(artifact); if (!artifact || !file) return response.status(404).json({ error: '产物不存在。' }); try { await oss?.ensure(userOf(request).id, artifact.kind === 'video' ? 'exports' : 'artifacts', artifact.id, file); response.download(file, artifact.name); } catch { response.status(502).json({ error: '产物暂时无法下载。' }); } });
app.patch('/api/settings', async (request, response) => {
  const user = userOf(request);
  const profile = await profileOf(user);
  const body = request.body as (Partial<AppSettings> & { applyToCurrentSession?: boolean }) | undefined;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return response.status(400).json({ error: '设置格式无效。' });
  if ('language' in body && body.language !== 'zh-CN' && body.language !== 'en-US') return response.status(400).json({ error: '不支持的语言。' });
  if ('chatBackground' in body && body.chatBackground !== null && (typeof body.chatBackground !== 'string' || body.chatBackground.length > 500_000)) return response.status(400).json({ error: '对话背景图片无效或过大。' });
  if ('applyToCurrentSession' in body && typeof body.applyToCurrentSession !== 'boolean') return response.status(400).json({ error: '设置格式无效。' });
  if (body.applyToCurrentSession && !('defaultModelId' in body)) return response.status(400).json({ error: '请选择对话模型。' });
  if ('defaultModelId' in body) {
    const id = body.defaultModelId;
    if (id !== null && (typeof id !== 'string' || !(await listPublicModels()).some((model) => model.id === id && model.kind === 'text' && model.enabled))) return response.status(400).json({ error: '对话模型不可用。' });
    if (body.applyToCurrentSession) {
      const session = getSession(profile.activeSessionId, user.id);
      if (!session) return response.status(404).json({ error: '对话不存在。' });
      if (state.jobs.some(job => job.sessionId === session.id && isActiveJob(job))) return response.status(409).json({ error: '请等当前任务完成后再切换。' });
      session.modelId = id!;
      session.updatedAt = now();
    }
    profile.settings.defaultModelId = id!;
  }
  if ('language' in body) profile.settings.language = body.language!;
  if ('chatBackground' in body) profile.settings.chatBackground = body.chatBackground!;
  await saveState(); response.json(await publicState(user));
});
app.use(((error, request, response, _next) => { if (error instanceof CreditError) { response.status(error.status).json({ error: error.message, code: error.code }); return; } if (error instanceof multer.MulterError) { response.status(400).json({ error: request.path.startsWith('/api/avatars') ? (error.code === 'LIMIT_FILE_SIZE' ? '形象图片不能超过 20 MB。' : '每次只能上传一张形象图片。') : error.code === 'LIMIT_FILE_SIZE' ? '单个文件不能超过 100 MB，请先压缩。' : '一次最多上传 6 个文件。' }); return; } response.status(500).json({ error: '处理请求时出错，请重试。' }); }) satisfies ErrorRequestHandler);
mountFrontendRoutes(app, path.join(root, 'dist'), publicBase);
app.listen(port, '127.0.0.1', () => console.log(`轻剪 API listening on http://127.0.0.1:${port}`));
void processQueue();
if (process.env.QINGJIAN_RELEASE_EVAL_STARTUP !== '0' && (existsSync(path.join(root, 'dist', 'release.json')) || process.env.QINGJIAN_RELEASE_EVAL_STARTUP === '1')) {
  void releaseEvaluations.enqueueCurrentRevision().catch(error => console.error(JSON.stringify({ event: 'release-evaluation.enqueue-failed', failure: executionFailure(error) })));
}
