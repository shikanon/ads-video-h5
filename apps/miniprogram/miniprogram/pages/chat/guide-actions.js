const { pages, stepsFor, optionsFor, chooseStep, quickReplies, durationLimit } = require('./template-guide');
const { notify } = require('../../utils/page');

const destination = id => pages.find(page => page.id === id && (page.route || page.action));
const picked = (guide, key) => guide.answers[key]?.id || '';
const maxOptions = 7;
const submit = /^(?:确认制作|开始制作|确认保存)[。！!]?$/u;
const controls = /^(?:取消(?:模板)?|重来|上一步|返回上一步|确认制作|开始制作|确认保存|继续模板|查看选项)[。！!]?$/u;
const usePage = /^(?:好|可以|去|去吧|去看看|打开|现在去|直达|带我去|帮我打开)[。！!]?$/u;
const acceptNavigation = /^(?:去吧|去看看|打开|现在去|直达|带我去|帮我打开)[。！!]?$/u;

function clearComposer(page) {
  page._recognized = null;
  page.setData({ prompt: '', cursor: 0, templateName: '', focus: false, voiceReady: false, error: '' });
}

function selectedAssetStillValid(guide, state, attached) {
  return stepsFor(guide).findIndex(step => step.kind && guide.answers[step.id] && !optionsFor(step,state,attached,guide).some(row=>row.id===picked(guide,step.id)));
}

module.exports = {
  data: { workGuide: null, guideStep: null, guideRecap: [], guideOptions: [], guideReplies: [], guideNav: null, guidePrompt: '', guideNote:'', guideDetail:'', guideHistoryOpen:false, guideDetailOpen:false, guideSubmitLabel:'确认制作', guideWarning: '', guideSubmitting:false },
  methods: {
    beginTemplateGuide(recipe, draft) {
      const guide = { ...recipe, step: 0, answers: {}, turns: [{ id: 1, role:'user', text:draft }], next:2 };
      this._offset = 0;
      clearComposer(this);
      this.setData({ workPanel: null, workPanelCommand: '', workNotice: '', workCatalogOpen: false, guideWarning: '',guideHistoryOpen:false,guideDetailOpen:false });
      if (wx.hideKeyboard) wx.hideKeyboard();
      this.showTemplateGuide(guide);
      if (getApp().state) this.render(getApp().state);
      this.saveDraft();
      this.scroll();
    },

    showTemplateGuide(guide) {
      if (!guide) {
        this.setData({ workGuide: null, guideStep: null, guideRecap: [], guideOptions: [], guideReplies: [], guideNav: null, guidePrompt: '',guideNote:'',guideDetail:'',guideHistoryOpen:false,guideDetailOpen:false });
        return;
      }
      const steps=stepsFor(guide), step=steps[guide.step];
      const state=getApp().state || {};
      const choices=optionsFor(step,state,this.data.attachmentIds || [],guide);
      const options=choices.slice(0,maxOptions).map(({id,name,hint})=>({id,name,...(hint?{hint}:{})}));
      const recap=steps.filter(row=>guide.answers[row.id]).map(row=>({id:row.id,label:row.label,value:guide.answers[row.id].label}));
      if (!step && guide.fixed) recap.push({id:'fixed',label:'成片规格',value:'30 秒 · 1080p'});
      if (!step && guide.revision&&!guide.fixed) recap.push({id:'fixed',label:'沿用原版规格',value:guide.revision.duration+' 秒 · '+guide.revision.resolution+'p'});
      const nav=step?.page && destination(step.page);
      const guideSubmitLabel=['note','schedule'].includes(guide.type)?'确认保存':'确认制作';
      const prompt=step?.ask || '确认本次要求';
      let note=!step&&['mv','sticker'].includes(guide.type)?'提交前会显示预计积分。':'';
      const detail=step?.detail?[step.detail]:[];
      if(step?.id==='duration') {
        const limit=durationLimit(guide,state);
        note='当前音源支持 '+(limit===5?'5':'5–'+limit)+' 秒。';
      }
      if(step?.kind && choices.length>maxOptions)note='也可输入完整名称。';
      if(step?.kind && !choices.length)note=nav?'导入素材后，回来继续选择。':'当前没有可用的视频模板。';
      const seed=step && guide.seed[step.id];
      if (step && seed) {
        const label=choices.find(row=>row.id===seed)?.name || seed;
        const preview=label.replace(/\s+/gu,' ').trim();
        note='已填写：'+(preview.length>36?preview.slice(0,36)+'…':preview);
        if(preview!==label || preview.length>36)detail.push(label);
      }
      if(nav)detail.push(nav.path);
      const sameStep=this.data.workGuide?.next===guide.next && this.data.workGuide?.step===guide.step && this.data.workGuide?.name===guide.name;
      this.setData({ workGuide:guide, guideStep:step ? {id:step.id,label:step.label} : null, guideRecap:recap,
        guideOptions:options, guideReplies:quickReplies(step,guide,state,options), guideNav:nav ? {id:nav.id,name:nav.name} : null,
        guidePrompt:prompt,guideNote:note,guideDetail:detail.join('\n'),guideSubmitLabel,
        guideHistoryOpen:Boolean(sameStep&&this.data.guideHistoryOpen),guideDetailOpen:Boolean(sameStep&&this.data.guideDetailOpen) });
    },

    toggleGuideHistory() { this.setData({guideHistoryOpen:!this.data.guideHistoryOpen}); },
    toggleGuideDetail() { this.setData({guideDetailOpen:!this.data.guideDetailOpen}); },

    async guideInput(raw, selectedId) {
      const guide=this.data.workGuide;
      if (!guide || this.data.workBusy || this._guideLaunching) return false;
      const answer=raw.trim();
      const looksLikeHelp=/(?:怎么|在哪|哪里|如何|哪个).{0,10}(?:导入|上传|找|打开|使用|进去)|这是什么|(?:这个|这里).{0,10}(?:按钮|页面|功能)|截图里/u.test(answer);
      if (!selectedId && !controls.test(answer) && !/^[@＠]/u.test(answer) && looksLikeHelp) return false;
      if (usePage.test(answer) && this.data.guideNav) {
        clearComposer(this);
        this.openGuidePage(this.data.guideNav.id);
        return true;
      }
      if (/^取消/u.test(answer) && controls.test(answer)) {
        clearComposer(this);
        this.showTemplateGuide(null);
        this.setData({ workNotice:'已退出这个模板。需要时可以再从「@」选用。',guideWarning:'' });
        this.saveDraft();
        this.scroll();
        return true;
      }
      if (/^(?:继续模板|查看选项)/u.test(answer)) {
        this.showTemplateGuide(guide);
        clearComposer(this);
        return true;
      }
      if (/^(?:重来|上一步|返回上一步)/u.test(answer) && controls.test(answer)) {
        const steps=stepsFor(guide), step=answer.startsWith('重来') ? 0 : Math.max(0,guide.step-1);
        const seed={...guide.seed};
        for(const row of steps.slice(step)) if(guide.answers[row.id])seed[row.id]=picked(guide,row.id);
        const answers=Object.fromEntries(steps.slice(0,step).filter(row=>guide.answers[row.id]).map(row=>[row.id,guide.answers[row.id]]));
        clearComposer(this);
        this.setData({guideWarning:''});
        this.showTemplateGuide({...guide,step,seed,answers});
        this.saveDraft();
        this.scroll();
        return true;
      }
      const step=stepsFor(guide)[guide.step];
      if (guide.type==='sticker' && step?.id==='name' && /^(?:用)?默认设置[。！!]?$/u.test(answer)) {
        const mode=guide.seed.mode==='static'?'static':'dynamic', style=String(guide.seed.style||'').trim().slice(0,240);
        const answers={...guide.answers,name:{id:'角色表情包',label:'角色表情包'},
          mode:{id:mode,label:mode==='static'?'静态表情':'动态表情，可做分享视频'},
          style:{id:style,label:style||'轻喵画风'}};
        clearComposer(this);
        this.setData({guideWarning:''});
        this.showTemplateGuide({...guide,step:stepsFor(guide).length,answers,next:guide.next+2});
        this.saveDraft();
        this.scroll();
        return true;
      }
      if (!step) {
        if (submit.test(answer)) await this.launchTemplateGuide(guide);
        else this.setData({guideWarning:'内容已经收齐。要提交请回复「'+this.data.guideSubmitLabel+'」，想修改可回复「上一步」。'});
        return true;
      }
      if (submit.test(answer)) {
        this.setData({guideWarning:'先确认当前的「'+step.label+'」，收齐后再制作。'});
        return true;
      }
      try {
        const state=getApp().state || {};
        const options=optionsFor(step,state,this.data.attachmentIds || [],guide);
        const visible=this.data.guideOptions;
        if (!selectedId && /^\d+$/u.test(answer) && (step.kind || step.options) && Number(answer)<=visible.length) selectedId=visible[Number(answer)-1]?.id;
        const value=chooseStep(step,answer,options,guide.seed[step.id],selectedId);
        if(step.id==='duration'&&Number(value.id)>durationLimit(guide,state)) {
          throw Error('音源只有 '+durationLimit(guide,state)+' 秒。请选更短的时长，或回上一步换一段音源。');
        }
        const turns=guide.turns.concat([
          {id:guide.next,role:'assistant',text:step.ask},
          {id:guide.next+1,role:'user',text:value.label},
        ]).slice(-20);
        clearComposer(this);
        this.setData({guideWarning:''});
        this.showTemplateGuide({...guide,step:guide.step+1,answers:{...guide.answers,[step.id]:value},turns,next:guide.next+2});
        this.saveDraft();
        this.scroll();
      } catch(e) {
        this.setData({guideWarning:e.message});
        this.scroll();
      }
      return true;
    },

    guideChoice(event) {
      const {id,step}=event.currentTarget.dataset;
      if(step!==this.data.guideStep?.id || !this.data.guideOptions.some(row=>row.id===id)) return;
      return this.guideInput('',id);
    },
    guideQuickReply(event) {
      const {id,step}=event.currentTarget.dataset;
      if(step!==this.data.guideStep?.id || this.data.sending || this.data.workBusy || this.data.uploading) return;
      const reply=this.data.guideReplies.find(row=>row.id===id);
      if(!reply) return;
      if(reply.fill) {
        if(this.data.prompt.trim()&&this.data.prompt!==reply.value) {
          this.setData({guideWarning:'输入框已有内容。可以先发送，或清空后再填入示例。'});
          return;
        }
        this._recognized=null;
        this.setData({prompt:reply.value,cursor:reply.value.length,editorCursor:reply.value.length,focus:true,voiceReady:false,guideWarning:''});
        return;
      }
      return this.guideInput(reply.value);
    },
    confirmGuide() { return this.guideInput(this.data.guideSubmitLabel); },
    previousGuide() { return this.guideInput('上一步'); },
    cancelGuide() { return this.guideInput('取消模板'); },

    async launchTemplateGuide(guide) {
      const app=getApp(), generation=app._generation, sessionId=this.data.sessionId, state=app.state;
      if (this.data.running && !['note','schedule'].includes(guide.type)) { this.setData({guideWarning:'当前对话还有任务运行。等任务结束或点「停止」后再确认制作。'}); return; }
      const invalid=selectedAssetStillValid(guide,state,this.data.attachmentIds || []);
      if(invalid>=0){
        const steps=stepsFor(guide);
        const answers=Object.fromEntries(steps.slice(0,invalid).map(step=>[step.id,guide.answers[step.id]]));
        this.showTemplateGuide({...guide,step:invalid,answers});
        this.setData({guideWarning:'刚才选的素材已不可用，请重新选择。'});
        this.saveDraft();
        return;
      }
      this._guideLaunching=true;
      clearComposer(this);
      this.setData({guideWarning:'',guideSubmitting:true});
      let completed=false;
      try {
        if (guide.type==='creative') {
          const topic=picked(guide,'topic'),requirements=picked(guide,'requirements');
          const prefix=guide.prompt || (guide.id==='science' ? '@知识科普动态图视频 ' : '@'+guide.id+' ');
          const message=prefix+topic+(requirements?'\n'+requirements:'');
          const included=picked(guide,'reference');
          completed=await this.sendChatRequest(this.guideVideoMessage(message),{interaction:'create',attachmentIds:included?[included]:this.data.attachmentIds});
        } else {
          let form;
          if (guide.type==='story') {
            const originalStory=guide.originalStory;
            const [left,right]=originalStory?.dialogue.roles || picked(guide,'roles').split('、');
            form={type:'story',name:originalStory?.title||picked(guide,'name'),left,right,text:picked(guide,'script'),timing:picked(guide,'timing'),actions:picked(guide,'actions'),originalStory,packId:guide.packId};
          } else if(guide.type==='mv'){
            const {folderOptions,audioOptions,resolutions}=this.guidePanelOptions(state);
            this.setData({folderOptions,audioOptions,resolutions});
            const original=guide.revision, requirements=picked(guide,'requirements');
            let text=requirements;
            if(original){
              const feedback='本次修复要求：'+requirements;
              const previous=String(original.instructions||'').trim().slice(0,12000-feedback.length-2);
              text=(previous?previous+'\n\n':'')+feedback;
            }
            form={type:'mv',folderIndex:folderOptions.findIndex(row=>row.id===(original?.folderId||picked(guide,'folder'))),
              audioIndex:audioOptions.findIndex(row=>row.id===(original?.audioId||picked(guide,'audio'))),duration:original?.duration||(guide.fixed?'30':picked(guide,'duration')),
              resolutionIndex:resolutions.indexOf(original?.resolution||(guide.fixed?1080:Number(picked(guide,'resolution').replace('p','')))),
              deliveryProfile:guide.fixed,repair:Boolean(original),revisionOf:original?.id,reviewSteps:true,text};
          } else if(guide.type==='note'){
            form={type:'note',name:picked(guide,'name'),text:picked(guide,'note')};
            this._inlineNote=null;
          } else if(guide.type==='batch'){
            const {batchTemplates}=this.guidePanelOptions(state);
            this.setData({batchTemplates});
            form={type:'batch',templateIndex:batchTemplates.findIndex(row=>row.id===picked(guide,'batchTemplate')),topics:picked(guide,'topics')};
          } else if(guide.type==='schedule'){
            form={type:'schedule',title:picked(guide,'name'),prompt:picked(guide,'schedulePrompt'),nextRunAt:picked(guide,'scheduleAt'),frequency:picked(guide,'frequency'),interaction:picked(guide,'interaction')};
          } else {
            form={type:'sticker',mode:picked(guide,'mode'),name:picked(guide,'name'),style:picked(guide,'style').slice(0,240),referenceMediaId:picked(guide,'reference')};
          }
          this.setData({ workPanel:form, workPanelCommand:'' });
          if (guide.type==='story') await this.startWorkStory();
          else if (guide.type==='mv') await this.submitWorkMv({ currentTarget:{dataset:{start:'yes'}} });
          else if (guide.type==='note') await this.saveWorkNote();
          else if (guide.type==='batch') await this.startWorkBatch();
          else if (guide.type==='schedule') await this.saveGuidedSchedule();
          else await this.startWorkSticker();
          if (generation!==app._generation || sessionId!==this.data.sessionId) return;
          completed=!this.data.workPanel;
          if (!completed) this.setData({workPanel:null,workPanelCommand:''});
        }
        if (generation!==app._generation || sessionId!==this.data.sessionId) return;
        if (completed){this.showTemplateGuide(null);this.saveDraft();}
        else if(this.data.error) this.setData({guideWarning:this.data.error});
      } catch(error) {
        if (generation===app._generation && sessionId===this.data.sessionId) this.setData({guideWarning:error.message});
      } finally {
        this._guideLaunching=false;
        this.setData({guideSubmitting:false});
        if(generation===app._generation && sessionId===this.data.sessionId) this.scroll();
      }
    },

    guideNavigationTap(event) {
      const id=event.currentTarget.dataset.id;
      if (this.data.guideNav?.id===id || this.data.messages.some(row=>row.navigation?.id===id)) this.openGuidePage(id);
    },

    acceptChatNavigation(reply) {
      if (!acceptNavigation.test(reply)) return false;
      const last=this.data.messages.at(-1);
      if (!last?.navigation || last.role!=='assistant') return false;
      clearComposer(this);
      this.openGuidePage(last.navigation.id);
      return true;
    },

    openGuidePage(id) {
      const page=destination(id);
      if (!page || this.data.sending || this.data.uploading || this.data.workBusy || this.data.voice!=='idle') return;
      this.saveDraft();
      if (page.action==='work') { this.switchMode({currentTarget:{dataset:{mode:'work'}}}); return; }
      if (page.action) { this[page.action](); return; }
      if (page.id==='chat' && this.data.mode==='work') { this.switchMode({currentTarget:{dataset:{mode:'chat'}}}); return; }
      if (page.tab) wx.switchTab({url:page.route,fail:()=>notify(Error('暂时无法打开'+page.name+'。'))});
      else wx.navigateTo({url:page.route,fail:()=>notify(Error('暂时无法打开'+page.name+'。'))});
    },
  },
};
