import type { MvRecreation } from '../shared/mvRecreation';
import type { Artifact, MediaItem } from '../shared/types';

export function videoDelivery(artifact: Artifact, project: MvRecreation | undefined, media: MediaItem[]) {
  const name = artifact.name.replace(/\.mp4$/i, '');
  const task = artifact.sticker?.task;
  const dialogue = task?.dialogue;
  const transcript = dialogue ? task.captions.map((line, i) =>
    (dialogue.speakers[i] === 0 ? '左：' : '右：') + line).join('\n') : '';
  const audio = project && media.find(item => item.ownerId === artifact.ownerId && item.id === project.audioId);
  const rights = dialogue && task.packId === 'qingmao-affection-v1'
    ? '角色素材：轻喵LightMao第2弹。'+(task.bgm?'配乐署名和发布授权待确认。':'成片没有音轨。')
    : project ? '素材和音源的发布授权待确认。'+(audio ? '本版音源：'+audio.name+'。' : '')
    : '请确认成片中使用的画面、音频和字体的发布授权。';
  const quality = dialogue
    ? '预览六个节拍，检查只动当前说话角色、气泡遮挡、台词可读性和结尾是否成立。'
    : project ? '完整试听，检查原曲连续性、镜头稳定性、人物遮挡和字幕时序。'
    : '完整预览，检查画面、声音、字幕和结尾。';
  const templateText = dialogue
    ? [
        '参考作品：'+name,
        '复用方式：在轻喵对话发送「@轻喵气泡短剧」。把角色、台词、动作和停留时间替换成本集内容。',
        '结构：第一句交代场景或矛盾，中间推进，结尾兑现反转。只让当前说话角色播放动作，保留听者反应位。',
        '规格：六句台词，横版 1920×1080，30 fps，单句 2.5–5 秒；附封面和可编辑工程。',
        '本版角色：'+dialogue.roles.join('、'),
        '本版停留时间（秒）：'+dialogue.beatSeconds.join(' / '),
        '本版动作编号：'+task.sceneIds.join(' / '),
        '本版台词：\n'+transcript,
        '质检：'+quality,
        '发布准备：'+rights,
      ].join('\n')
    : project ? [
        '参考作品：'+name,
        '复用方式：'+(project.deliveryProfile?'在轻喵对话发送「@轻喵30秒音乐MV」，选择原素材和可发布音源的片段。':'在轻喵对话发送「@音乐MV」，选择原素材和音源。'),
        '结构：开场建立主题，中段沿动作或关系推进，结尾呼应。镜头优先保留可辨认的人物与动作，转场按叙事需要使用。',
        '本版规格：'+project.duration+' 秒、'+(project.resolution?project.resolution+'p、':'')+'30 fps，配乐沿用所选音源。',
        '可替换：故事、镜头素材、音源、发布文案，以及已经校对的歌词和时间码。',
        '质检：'+quality,
        '发布准备：'+rights,
      ].join('\n') : undefined;
  return {
    templateText,
    title: name,
    caption: dialogue ? '《'+name+'》｜'+task.captions[0]
      : project ? name+'。使用所选素材和音乐剪辑。' : name,
    tags: dialogue ? '轻喵剧情动画 · 气泡短剧' : project ? '轻喵音乐MV · 素材剪辑' : '',
    checks: [quality, rights, '按目标平台要求填写 AI 创作声明和素材署名。发布后在作品列表核对状态。'],
  };
}
