/**
 * 演示曲库。
 *
 * 所有歌词均为本项目原创 / 无版权演示文本（不是任何已发行歌曲的歌词），
 * 封面由 SVG 程序化生成。产品运行时不内置任何第三方音频或版权歌词，
 * 这也是 docs/03 里「自带内容零授权风险」的示范。
 */

import { coverSvg } from '../lib/covers';

export type TrackSource = 'demo' | 'local' | 'subsonic';

export interface Track {
  id: string;
  title: string;
  artist: string;
  albumId: string;
  album: string;
  duration: number;
  bpm?: number;
  year: number;
  cover: string;
  /** 演示用的内嵌歌词文本（真实产品从文件/服务器读取） */
  lyrics?: string;
  lyricsFormat?: 'eslrc' | 'lrc' | 'ttml';
  /** 音源：演示 / 本地文件 / Navidrome */
  source?: TrackSource;
  /** 可直接播放的 URL（本地 blob、Tauri convertFileSrc、服务器 stream） */
  url?: string;
  /** 本地文件路径（Tauri 重载后可重新生成 URL） */
  audioPath?: string;
  /** 同目录歌词路径（Tauri 用命令读取） */
  lyricsPath?: string;
  /** 服务器歌曲 id */
  serverId?: string;
  serverAlbumId?: string;
}

export interface Album {
  id: string;
  title: string;
  artist: string;
  year: number;
  cover: string;
  description: string;
  trackIds: string[];
  source?: TrackSource;
  /** Navidrome 专辑 id */
  serverId?: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  cover: string;
}

const PALETTES = {
  night: { c1: '#0b1020', c2: '#1b2a4a', c3: '#8fb6ff', motif: 'wave' as const },
  amber: { c1: '#241505', c2: '#6b3f12', c3: '#f0b467', motif: 'sun' as const },
  rain: { c1: '#0d1a1b', c2: '#1d3b3a', c3: '#8fd6c8', motif: 'ridge' as const },
  fold: { c1: '#150d16', c2: '#3a1d35', c3: '#d79bd0', motif: 'grid' as const },
  flare: { c1: '#1a0a08', c2: '#5c1f14', c3: '#ff9b74', motif: 'sun' as const },
  still: { c1: '#0a1013', c2: '#16303a', c3: '#7fc7d9', motif: 'wave' as const },
  neon: { c1: '#0d0a1a', c2: '#2c1d52', c3: '#b39bff', motif: 'grid' as const },
  zero: { c1: '#101112', c2: '#2a2d31', c3: '#c9ced6', motif: 'ridge' as const },
};

const cover = (title: string, artist: string, key: keyof typeof PALETTES, seed: number) => {
  const p = PALETTES[key];
  return coverSvg({ title, artist, c1: p.c1, c2: p.c2, c3: p.c3, motif: p.motif, seed });
};

/* ------------------------------------------------------------------ */
/* 原创演示歌词：夜航 / Night Flight（逐字 ESLRC + 双语）              */
/* ------------------------------------------------------------------ */

const NIGHT_FLIGHT = `[ti:夜航]
[ar:星野计划]
[al:夜航]
[by:LyraFlow demo]
[language:zh-Hans]
[00:12.00]<00:12.00>城<00:12.30>市<00:12.60>的<00:12.90>灯 <00:13.35>沉<00:13.75>入<00:14.15>海<00:14.55>底
[00:12.00]City lights sinking into the sea
[00:17.00]<00:17.00>我<00:17.30>把<00:17.60>名<00:17.90>字 <00:18.35>交<00:18.75>给<00:19.15>风
[00:17.00]I hand my name to the wind
[00:22.00]<00:22.00>云<00:22.35>层<00:22.70>之<00:23.05>上 <00:23.55>没<00:23.90>有<00:24.25>方<00:24.60>向
[00:22.00]Above the clouds there is no direction
[00:27.00]<00:27.00>只<00:27.30>有<00:27.60>心<00:27.90>跳 <00:28.40>在<00:28.80>导<00:29.20>航
[00:27.00]Only a heartbeat keeps the course
[00:33.00]<00:33.00>夜<00:33.30>航 <00:33.80>夜<00:34.10>航 <00:34.60>别<00:34.95>问<00:35.30>我<00:35.65>去<00:36.00>哪<00:36.35>里
[00:33.00]Night flight — don't ask where I go
[00:38.00]<00:38.00>月<00:38.35>光<00:38.70>是<00:39.05>唯<00:39.40>一<00:39.75>的<00:40.10>坐<00:40.45>标
[00:38.00]Moonlight is the only coordinate
[00:43.00]<00:43.00>夜<00:43.30>航 <00:43.80>夜<00:44.10>航 <00:44.60>把<00:44.95>昨<00:45.30>天<00:45.65>留<00:46.00>在<00:46.35>岸
[00:43.00]Night flight — leave yesterday ashore
[00:48.00]<00:48.00>我<00:48.30>在<00:48.60>星<00:48.90>群<00:49.20>里 <00:49.75>慢<00:50.10>慢<00:50.45>变<00:50.80>轻
[00:48.00]Among the stars I grow weightless
[00:56.00]如果风停了 就让我停在这里
[00:56.00]If the wind stops, let me rest right here
[01:01.00]让引擎的低鸣 替我说完那句
[01:01.00]Let the engine hum finish my sentence
[01:06.00]我把眼睛 借给天际
[01:06.00]I lend my eyes to the horizon
[01:11.00]看见自己在 逆光飞行
[01:11.00]And see myself flying against the light
[01:25.00]夜航 夜航 别问我去哪里
[01:25.00]Night flight — don't ask where I go
[01:30.00]所有的远处 都在靠近
[01:30.00]Every distance is coming near
[01:35.00]夜航 夜航 把明天交给黎明
[01:35.00]Night flight — hand tomorrow to the dawn
[01:40.00]我在星群里 慢慢变轻
[01:40.00]Among the stars I grow weightless
[01:52.00]如果风停了 就让我停在这里
[01:52.00]If the wind stops, let me rest right here
[01:57.00]让引擎的低鸣 替我说完那句
[01:57.00]Let the engine hum finish my sentence
[02:06.00]夜航 夜航 别问我去哪里
[02:06.00]Night flight — don't ask where I go
[02:11.00]月光是唯一的坐标
[02:11.00]Moonlight is the only coordinate
[02:16.00]夜航 夜航 把昨天留在岸
[02:16.00]Night flight — leave yesterday ashore
[02:21.00]我在星群里 慢慢变轻
[02:21.00]Among the stars I grow weightless
`;

/* ------------------------------------------------------------------ */
/* 原创演示歌词：琥珀黄昏（标准 LRC + 双语）                           */
/* ------------------------------------------------------------------ */

const AMBER_DUSK = `[ti:琥珀黄昏]
[ar:林间电台]
[al:琥珀黄昏]
[language:zh-Hans]
[00:10.00]琥珀色的黄昏 慢慢落下
[00:10.00]The amber dusk is falling slow
[00:16.50]把整条街 泡成透明的糖
[00:16.50]Steeping the whole street in clear sugar
[00:23.00]你说走吧 趁天还没黑
[00:23.00]You said, let's go before it gets dark
[00:29.50]我们沿着 铁轨的方向
[00:29.50]We followed the direction of the rails
[00:36.00]风把影子拉得很长 很长
[00:36.00]The wind stretches our shadows long, so long
[00:43.00]长到可以 绕回那年夏天
[00:43.00]Long enough to loop back to that summer
[00:50.00]琥珀色的黄昏 请别落下
[00:50.00]Amber dusk, please don't fall yet
[00:57.00]我还想 再看一会儿
[00:57.00]I want to watch a little longer
[01:06.00]如果时间真的有重量
[01:06.00]If time truly has weight
[01:12.00]它一定像这块琥珀 一样安静
[01:12.00]It must be as quiet as this amber
[01:20.00]风把影子拉得很长 很长
[01:20.00]The wind stretches our shadows long, so long
[01:27.00]长到可以 绕回那年夏天
[01:27.00]Long enough to loop back to that summer
`;

/* ------------------------------------------------------------------ */
/* 原创演示歌词：雨后天青（TTML，逐字）                                */
/* ------------------------------------------------------------------ */

const AFTER_RAIN_TTML = `<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xml:lang="zh-Hans">
  <head><metadata><ttm:title>雨后天青</ttm:title></metadata></head>
  <body><div>
    <p begin="00:12.000" end="00:18.000">
      <span begin="00:12.000" end="00:12.700">雨</span><span begin="00:12.700" end="00:13.400">停</span><span begin="00:13.400" end="00:14.100">之</span><span begin="00:14.100" end="00:14.800">后</span>
      <span begin="00:14.800" end="00:15.500">天</span><span begin="00:15.500" end="00:16.200">青</span><span begin="00:16.200" end="00:17.000">色</span>
    </p>
    <p begin="00:19.000" end="00:25.000">
      <span begin="00:19.000" end="00:19.800">屋</span><span begin="00:19.800" end="00:20.600">檐</span><span begin="00:20.600" end="00:21.400">还</span><span begin="00:21.400" end="00:22.200">在</span>
      <span begin="00:22.200" end="00:23.000">滴</span><span begin="00:23.000" end="00:23.800">答</span><span begin="00:23.800" end="00:24.600">答</span>
    </p>
    <p begin="00:27.000" end="00:33.000">我数着第几个 没有你的清晨</p>
    <p begin="00:27.000" end="00:33.000" ttm:role="x-translation">Counting the mornings without you</p>
    <p begin="00:35.000" end="00:41.000">石板路收起了 昨夜的倒影</p>
    <p begin="00:35.000" end="00:41.000" ttm:role="x-translation">The stone road folds away last night's reflection</p>
    <p begin="00:45.000" end="00:52.000">雨后天青 是最难调的颜色</p>
    <p begin="00:52.000" end="00:59.000">像有些话 说出口就旧了</p>
    <p begin="01:04.000" end="01:11.000">我把伞收好 站在光里</p>
    <p begin="01:14.000" end="01:21.000">等一阵风 把天空吹干</p>
  </div></body>
</tt>`;

/* ------------------------------------------------------------------ */
/* 原创演示歌词：逆光飞行（逐字 + 高 BPM）                              */
/* ------------------------------------------------------------------ */

const BACKLIGHT = `[ti:逆光飞行]
[ar:白噪乐队]
[al:逆光飞行]
[00:08.00]<00:08.00>把<00:08.25>耳<00:08.50>机<00:08.75>的<00:09.00>线 <00:09.40>拉<00:09.70>成<00:10.00>航<00:10.30>线
[00:13.00]<00:13.00>我<00:13.30>逆<00:13.60>着<00:13.90>光 <00:14.30>往<00:14.60>前
[00:18.00]<00:18.00>所<00:18.25>有<00:18.50>的<00:18.75>噪<00:19.00>音 <00:19.40>都<00:19.70>在<00:20.00>后<00:20.30>退
[00:23.00]心跳是唯一的鼓点
[00:28.00]逆光飞行 别回头
[00:33.00]让风把答案吹走
[00:38.00]逆光飞行 别停留
[00:43.00]我本来就不属于地面
[00:52.00]如果坠落 也要朝着太阳
[00:57.00]把影子 甩在身后
`;

const tracks: Track[] = [
  {
    id: 't1',
    title: '夜航',
    artist: '星野计划',
    albumId: 'a1',
    album: '夜航',
    duration: 214,
    bpm: 92,
    year: 2026,
    cover: '',
    lyrics: NIGHT_FLIGHT,
    lyricsFormat: 'eslrc',
  },
  {
    id: 't2',
    title: '琥珀黄昏',
    artist: '林间电台',
    albumId: 'a2',
    album: '琥珀黄昏',
    duration: 236,
    bpm: 78,
    year: 2025,
    cover: '',
    lyrics: AMBER_DUSK,
    lyricsFormat: 'lrc',
  },
  {
    id: 't3',
    title: '雨后天青',
    artist: '潮汐研究所',
    albumId: 'a3',
    album: '静水',
    duration: 198,
    bpm: 70,
    year: 2025,
    cover: '',
    lyrics: AFTER_RAIN_TTML,
    lyricsFormat: 'ttml',
  },
  {
    id: 't4',
    title: '城市褶皱',
    artist: '星野计划',
    albumId: 'a1',
    album: '夜航',
    duration: 205,
    bpm: 104,
    year: 2026,
    cover: '',
  },
  {
    id: 't5',
    title: '逆光飞行',
    artist: '白噪乐队',
    albumId: 'a4',
    album: '逆光飞行',
    duration: 187,
    bpm: 128,
    year: 2026,
    cover: '',
    lyrics: BACKLIGHT,
    lyricsFormat: 'eslrc',
  },
  {
    id: 't6',
    title: '静水',
    artist: '潮汐研究所',
    albumId: 'a3',
    album: '静水',
    duration: 248,
    bpm: 66,
    year: 2025,
    cover: '',
  },
  {
    id: 't7',
    title: '霓虹碎片',
    artist: '林间电台',
    albumId: 'a5',
    album: '霓虹碎片',
    duration: 221,
    bpm: 110,
    year: 2026,
    cover: '',
  },
  {
    id: 't8',
    title: '归零',
    artist: '白噪乐队',
    albumId: 'a4',
    album: '逆光飞行',
    duration: 194,
    bpm: 96,
    year: 2026,
    cover: '',
  },
];

const albumSpecs: { id: string; title: string; artist: string; year: number; description: string; palette: keyof typeof PALETTES; seed: number }[] = [
  { id: 'a1', title: '夜航', artist: '星野计划', year: 2026, description: '一张关于夜班航线与城市灯火的专辑。', palette: 'night', seed: 11 },
  { id: 'a2', title: '琥珀黄昏', artist: '林间电台', year: 2025, description: '木吉他、磁带底噪与夏天的尾巴。', palette: 'amber', seed: 23 },
  { id: 'a3', title: '静水', artist: '潮汐研究所', year: 2025, description: '雨声采样与环境音乐，适合深夜。', palette: 'rain', seed: 37 },
  { id: 'a4', title: '逆光飞行', artist: '白噪乐队', year: 2026, description: '高 BPM 的后摇，鼓点是唯一的坐标。', palette: 'flare', seed: 41 },
  { id: 'a5', title: '霓虹碎片', artist: '林间电台', year: 2026, description: '合成器与城市夜景的拼贴。', palette: 'neon', seed: 53 },
  { id: 'a6', title: '归零', artist: '白噪乐队', year: 2026, description: '把音量拧到零，再重新开始。', palette: 'zero', seed: 67 },
];

export const albums: Album[] = albumSpecs.map((spec) => ({
  id: spec.id,
  title: spec.title,
  artist: spec.artist,
  year: spec.year,
  description: spec.description,
  cover: cover(spec.title, spec.artist, spec.palette, spec.seed),
  trackIds: tracks.filter((t) => t.albumId === spec.id).map((t) => t.id),
}));

export const albumById = new Map(albums.map((a) => [a.id, a]));

export const tracksWithCovers: Track[] = tracks.map((t) => ({
  ...t,
  cover: albumById.get(t.albumId)?.cover ?? cover(t.title, t.artist, 'fold', 3),
}));

export const trackById = new Map(tracksWithCovers.map((t) => [t.id, t]));

export const playlists: Playlist[] = [
  {
    id: 'p1',
    name: '深夜循环',
    description: '灯关掉之后，留给自己的四首歌。',
    trackIds: ['t1', 't3', 't2', 't6'],
    cover: tracksWithCovers[0]!.cover,
  },
  {
    id: 'p2',
    name: '通勤 30 分钟',
    description: '地铁进站前刚好播完。',
    trackIds: ['t4', 't5', 't7', 't8'],
    cover: tracksWithCovers[4]!.cover,
  },
  {
    id: 'p3',
    name: '雨天备用',
    description: '雨声、钢琴、和一个不赶时间的下午。',
    trackIds: ['t3', 't6', 't2'],
    cover: tracksWithCovers[2]!.cover,
  },
];

export const playlistById = new Map(playlists.map((p) => [p.id, p]));

export const demoLibrary = {
  albums,
  tracks: tracksWithCovers,
  playlists,
};

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
