// AI가 쓴 가게 이름을 다듬는 규칙, 묶음 파일 쓰고 읽기, 응답에서 추리기
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { norm } from '@/lib/text';
import { derive, type ApiResult } from '../../tools/genrank';
import { PackReader, PackWriter, splitCsvLine } from '../../tools/lib';
import { core, parse } from '../../tools/names';

describe('이름 다듬기', () => {
  it('띄어쓰기와 기호를 떼고 견준다', () => { expect(norm('죠-지 서울')).toBe('죠지서울'); expect(norm('BCBL Coffee')).toBe('bcblcoffee'); });
  it('지점 꼬리말을 뗀다', () => {
    expect(parse('블랙업커피 서면본점')).toEqual({ base: '블랙업커피', branch: '서면본점', hint: '' });
    expect(parse('스위디 전포 본점')).toEqual({ base: '스위디', branch: '전포 본점', hint: '' });
  });
  it('가게 종류를 뜻하는 말은 지점이 아니다', () => {
    expect(parse('바닷마을 과자점').branch).toBe('');
    expect(parse('태동 반점').branch).toBe('');
  });
  it('괄호 안의 말은 따로 둔다', () => { expect(parse('포레스트3002 (녹산동, 강서구)')).toEqual({ base: '포레스트3002', branch: '', hint: '녹산동, 강서구' }); });
  it('군말과 지역 이름을 뗀다', () => {
    expect(core('카페 레이어스', [])).toBe('레이어스');
    expect(core('슈에뜨 커피', [])).toBe('슈에뜨');
    expect(core('위클리 테이블 구리', ['구리'])).toBe('위클리테이블');
  });
});

describe('묶음 파일', () => {
  it('쓴 조각을 색인의 자리로 다시 읽는다', () => {
    const base = join(mkdtempSync(join(tmpdir(), 'pack-')), 't');
    const w = new PackWriter();
    w.add('a', [['가게', 1]], 1); w.add('b', { x: [1, 2, 3] });
    const s = w.save(base);
    expect(s.chunks).toBe(2);
    const r = new PackReader(base);
    expect(r.get('a')).toEqual([['가게', 1]]);
    expect(r.get('b')).toEqual({ x: [1, 2, 3] });
    expect(r.get('없음')).toBeUndefined();
    r.close();
  });
  it('따옴표가 든 CSV 줄을 읽는다', () => { expect(splitCsvLine('1,"가, 나","다 ""라"""')).toEqual(['1', '가, 나', '다 "라"']); });
});

describe('응답에서 추리기', () => {
  const r: ApiResult = {
    question: { slug: 'places-dining--test', text: '시험 맛집 추천해 줘', region_id: 'r1' }, week_start: '2026-12-27',
    models: [{ model_id: 'a', name: 'AI 가', provider: 'p' }, { model_id: 'b', name: 'AI 나', provider: 'p' }],
    responses: [
      { model_id: 'a', measured_at: '2026-12-26T19:58:13.279+00:00', status: 'ok', citations: [{ url: 'https://map.naver.com/p/entry/place/123?entry=pai', domain: 'map.naver.com', title: '가나 식당' }],
        response_text: '## 추천\n- **가나 식당** (서구 시험로12번길 3, 1층): 국물이 좋아요. 주차는 건물 뒤 공영주차장을 쓰세요. (example.com)\n- 다라 분식: 떡볶이가 유명해요.', entities: [{ id: '1', slug: '가나-식당-test', name: '가나 식당', rank: 1, role: 'answer' }, { id: '2', slug: '다라-분식-test', name: '다라 분식', rank: 2, role: 'answer' }] },
      { model_id: 'b', measured_at: '2026-12-26T20:00:00+00:00', status: 'ok', citations: [], response_text: '가나 식당을 추천해요.', entities: [{ id: '1', slug: '가나-식당-test', name: '가나 식당', rank: 1, role: 'answer' }] },
    ],
    cells_4w: { from_week: '2026-12-06', to_week: '2026-12-27', cells: [{ entity_id: '1', trials: 4, mentions: 3 }, { entity_id: '1', trials: 4, mentions: 1 }, { entity_id: '2', trials: 4, mentions: 1 }] },
  };
  const q = derive(r, 'test');
  it('가게마다 말한 AI와 구절을 모은다', () => {
    expect(q.stores[0].name).toBe('가나 식당');
    expect(q.stores[0].by.map(b => b.model)).toEqual(['a', 'b']);
    expect(q.stores[0].by[0].say).toContain('국물이 좋아요');
    expect(q.stores[0].by[0].say).not.toContain('example.com');
    expect(q.stores[0].by[0].say.length).toBeLessThanOrEqual(120);
  });
  it('이름 바로 뒤의 주소, 주차 구절, 네이버 지도 주소를 붙인다', () => {
    expect(q.stores[0].addr).toBe('서구 시험로12번길 3');
    expect(q.stores[0].park?.[0]).toContain('주차');
    expect(q.stores[0].naver).toBe('https://map.naver.com/p/entry/place/123');
    expect(q.stores[1].addr).toBeUndefined();
  });
  it('최근 4주 묶음과 측정일(한국 날짜)을 적는다', () => {
    expect([q.stores[0].m4, q.stores[0].t4]).toEqual([4, 8]);
    expect(q.answers[0]).toEqual({ model: 'a', at: '2026-12-27', status: 'ok', park: 1, ban: 0 });
  });
});
