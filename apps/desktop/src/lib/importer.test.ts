import { describe, expect, it } from 'vitest';
import { parseTrackName } from './importer';

describe('parseTrackName', () => {
  it('优先解析「艺人 - 标题」', () => {
    expect(parseTrackName('星野计划 - 夜航.mp3', '夜航')).toEqual({ artist: '星野计划', title: '夜航' });
    expect(parseTrackName('Aimer - 残響散歌.flac', 'album')).toEqual({ artist: 'Aimer', title: '残響散歌' });
  });

  it('去掉音轨号', () => {
    expect(parseTrackName('01. 夜航.mp3', '夜航')).toEqual({ artist: '夜航', title: '夜航' });
    expect(parseTrackName('03 - 城市褶皱.m4a', '夜航')).toEqual({ artist: '夜航', title: '城市褶皱' });
  });

  it('没有分隔符时回退到文件夹名', () => {
    expect(parseTrackName('Intro.wav', '静水')).toEqual({ artist: '静水', title: 'Intro' });
  });

  it('空文件夹名不产生空艺人', () => {
    expect(parseTrackName('Track01.ogg', '')).toEqual({ artist: '未知艺人', title: 'Track01' });
  });
});
