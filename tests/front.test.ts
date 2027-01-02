import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_COND } from '@/lib/fines';
import { offset } from '@/lib/geo';
import { isStale, watch } from '@/lib/load';
import { nextVisit } from '@/lib/local';
import { replyText, ticketText } from '@/lib/send';
import type { StorePage } from '@/lib/site';
import { verdict } from '@/lib/verdict';
import { searchAreas } from '@/lib/search';
import { frontPool, pickFront, pickHoods } from '../tools/front';
import { bandGap, standOf } from '../tools/road-check';

const facts = { known: true, wait: false, pos: 'building' as const, hit: null, line: 0 as const, missing: [], cond: DEFAULT_COND };
const hit = (k: 'hydrant' | 'bus' | 'school') => ({ k, gap: 5, p: [127, 37.5] as [number, number] });

describe('딱지에 적는 말', () => {
  it('소방시설은 8만 원이고, 표지가 없으면 4만 원이라고 함께 적는다', () => {
    const v = verdict({ ...facts, hit: hit('hydrant') });
    expect([v.won, v.tone, v.title, v.note]).toEqual([8, 'fine', '소방시설 5m 안', '빨간 선·표지 없으면 4만 원이에요.']);
    expect(verdict({ ...facts, hit: hit('hydrant'), cond: { ...DEFAULT_COND, vehicle: 'van' } }).note).toContain('5만 원');
  });
  it('버스정류소에는 표지 조건을 적지 않는다', () => { expect(verdict({ ...facts, hit: hit('bus') }).note).toBe(''); });
  it('어린이 보호구역은 구역 안일 때만의 값이다', () => { expect(verdict({ ...facts, hit: hit('school') }).tone).toBe('maybe'); });
  it('건물 기준인 가게에는 문 앞이라고 쓰지 않는다', () => { for (const h of [hit('hydrant'), hit('bus'), null]) expect(JSON.stringify(verdict({ ...facts, hit: h }))).not.toContain('문 앞'); });
  it('금지 구역이 안 보이거나 위치를 모를 때도 할 말이 있다', () => {
    expect(verdict(facts).tone).toBe('none');
    expect(verdict({ ...facts, known: false }).tone).toBe('ask');
    expect(verdict({ ...facts, wait: true }).tone).toBe('wait');
  });
  it('보내는 글은 때와 가게, 값을 말하고 얼마로 바뀌는지는 넘겨야 안다고 한다', () => {
    const v = verdict({ ...facts, hit: hit('hydrant') });
    expect(ticketText({ name: '오구반점', v, when: '내일 저녁 7시' })).toBe('내일 저녁 7시 오구반점, 앞에 차 대면 딱지 8만 원이래. 넘기면 값이 바뀐대.');
    expect(ticketText({ name: '오구반점', v, when: '내일 저녁 7시', ai: true })).toBe('내일 저녁 7시 오구반점, 앞에 차 대면 딱지 8만 원이래. 추천한 AI는 그 말은 쏙 뺐더라. 넘기면 값이 바뀐대.');
    expect(ticketText({ name: '오구반점', v: verdict(facts), when: '내일 저녁 7시' })).not.toContain('만 원');
    expect(replyText('청계2(북2) 주차장')).toBe('딱지 넘겼어. 청계2(북2) 주차장에 댈게.');
  });
});

describe('느릴 때와 못 받았을 때', () => {
  it('3초가 넘으면 알리고 15초가 넘으면 그만둔다', async () => {
    vi.useFakeTimers();
    const slow = vi.fn(), never = watch(new Promise(() => undefined), slow), failed = expect(never).rejects.toThrow('timeout');
    await vi.advanceTimersByTimeAsync(2900); expect(slow).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200); expect(slow).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(12000); await failed;
    vi.useRealTimers();
  });
  it('제때 오면 느리다고 하지 않는다', async () => { const slow = vi.fn(); expect(await watch(Promise.resolve(7), slow)).toBe(7); expect(slow).not.toHaveBeenCalled(); });
  it('열이틀이 지나면 지난 자료로 본다', () => {
    expect(isStale('2026-12-27', Date.parse('2027-01-05T00:00:00+09:00'))).toBe(false);
    expect(isStale('2026-12-27', Date.parse('2027-01-09T00:00:00+09:00'))).toBe(true);
  });
});

describe('첫 화면에 먼저 나오는 가게', () => {
  const s = (key: string, day?: string) => ({ key, name: key, path: `/e/${key}/`, at: 0, day });
  it('다가오는 약속이 먼저, 지난 약속은 건너뛴다', () => {
    expect(nextVisit([s('저장만'), s('지난', '2026-12-01'), s('나중', '2027-02-01'), s('먼저', '2027-01-02')], '2026-12-31')?.key).toBe('먼저');
    expect(nextVisit([s('지난', '2026-12-01'), s('저장만')], '2026-12-31')?.key).toBe('저장만');
    expect(nextVisit([s('지난', '2026-12-01')], '2026-12-31')).toBeNull();
  });
  const page = (i: number, over: Partial<StorePage> = {}): StorePage => ({
    slug: `s${i}`, name: `가게${i}`, region: { slug: `r${i % 9}`, name: '구' }, leaf: 'places-dining', where: '서울', place: { how: 'name', lng: 127, lat: 37.5, sgg: 11140, dong: '', shop: '' } as StorePage['place'],
    ai: 4, total: 6, m4: 30 - i, t4: 24, from4: '', week: '2026-12-27', qs: [{ slug: 'q', text: '맛집', leaf: 'places-dining', by: [{ model: 'openai/gpt-6-luna', rank: 1, say: '' }, { model: 'google/gemini-3.5-flash-lite', rank: 2, say: '' }], park: i % 5 ? [] : ['주차도 가능하고 자리가 넓은 곳이에요.'] }],
    door: { amount: 8, kind: 'hydrant', gap: 5 }, cover: {}, zones: [], lots: [{ p: [127, 37.5], n: '공영', pub: 1, fee: 0, hours: '00:00~23:59', d: 100 }], asOf: {}, mates: [], page: true, ...over,
  });
  const all = Array.from({ length: 20 }, (_, i) => page(i));
  it('같은 날에는 같은 가게, 다음 날에는 다른 가게가 나온다', () => {
    const a = pickFront(all, '2027-01-05', {}), b = pickFront(all, '2027-01-06', {});
    expect(pickFront([...all].reverse(), '2027-01-05', {}).slug).toBe(a.slug);
    expect(b.slug).not.toBe(a.slug);
    expect([a.pool, a.hour, a.rows.length, a.said.length]).toEqual([20, 19, 6, 3]);
    expect(a.rows.some(r => r.slug === a.slug)).toBe(false);
  });
  it('저녁에 여는 주차장이 없으면 낮 12시로 시작하고, 둘 다 없으면 고르지 않는다', () => {
    const lots = (hours: string) => ({ lots: [{ p: [127, 37.5] as [number, number], n: '공영', pub: 1 as const, fee: 0, hours, d: 100 }] });
    expect(pickFront([page(1, lots('09:00~18:00'))], '2027-01-05', {}).hour).toBe(12);
    expect(pickFront([page(1, lots('00:00~06:00')), page(2)], '2027-01-05', {}).slug).toBe('s2');
  });
  it('차가 설 자리가 있는 가게만 추려 주면 그 차례로 돌고, 이틀 잇달아 같은 가게가 나오지 않는다', () => {
    const good = frontPool(all, '2027-01-05', {}).filter((_, i) => i % 3 !== 1), days = ['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'].map(d => pickFront(all, d, {}, good).slug);
    expect(new Set(days).size).toBe(4);
    expect(days.every(s => good.some(g => g.slug === s))).toBe(true);
  });
  it('고지서를 받을 대화창이 없는 AI만 추천한 가게는 세우지 않고, ChatGPT가 받을 딱지를 먼저 돌린다', () => {
    const by = (...models: string[]) => ({ qs: [{ slug: 'q', text: '맛집', leaf: 'places-dining', by: models.map((model, i) => ({ model, rank: i + 1, say: '' })), park: [] }] });
    expect(frontPool([page(1, by('serpapi/naver-ai-mode', 'serpapi/google-ai-overview')), page(2, by('anthropic/claude-haiku-5.5', 'google/gemini-3.5-flash-lite')), page(3, by('openai/gpt-6-luna', 'serpapi/naver-ai-mode'))], '2027-01-05', {}).map(s => s.slug)).toEqual(['s3', 's2']);
  });
  it('제목 첫 줄에 이름이 안 들어가는 가게는 첫 화면에 세우지 않는다', () => { expect(pickFront([page(1, { name: '이름이 아주 긴 가게 본점' }), page(2)], '2027-01-05', {}).slug).toBe('s2'); });
  it('구역이 건물에서 먼 가게는 앞이라고 하지 않는다', () => { expect(pickFront([page(1, { door: { amount: 8, kind: 'hydrant', gap: 25 } }), page(2)], '2027-01-05', {}).slug).toBe('s2'); });
});

describe('동네마다의 오늘 딱지', () => {
  const page = (i: number, region: string, over: Partial<StorePage> = {}): StorePage => ({
    slug: `${region}-${i}`, name: `가게${i}`, region: { slug: region, name: region }, leaf: 'places-dining', where: region, place: { how: 'name', lng: 127, lat: 37.5, sgg: 11140, dong: '', shop: '' } as StorePage['place'],
    door: { amount: 4, kind: 'bus', gap: 6 } as StorePage['door'], ai: 6 - (i % 5), m4: 10, total: 6, page: true, lots: [], qs: [], ...over,
  } as unknown as StorePage);
  const all = [...[1, 2, 3, 4].map(i => page(i, 'seoul-jung')), page(1, 'busan'), page(2, 'busan', { door: { amount: 0, kind: null } as StorePage['door'] })];
  it('앞에 1분 단속 구역이 있는 가게만, 사흘치를 날마다 다른 가게로 적는다', () => {
    const a = pickHoods(all, '2027-01-02', {});
    expect(Object.keys(a.hoods)).toEqual(['busan', 'seoul-jung']);
    expect(new Set(a.hoods['seoul-jung']).size).toBe(3);
    expect(a.hoods['busan']).toEqual(['busan-1', 'busan-1', 'busan-1']);
  });
  it('어제 적어 둔 내일의 가게와 오늘 새로 구운 가게가 같다', () => {
    expect(pickHoods(all, '2027-01-02', {}).hoods['seoul-jung'][1]).toBe(pickHoods(all, '2027-01-03', {}).hoods['seoul-jung'][0]);
  });
});

describe('차가 설 자리', () => {
  const o: [number, number] = [127, 37.5], at = (x: number, y: number) => offset(o, x, y);
  const road = (y: number) => [{ pts: [[-120, y], [120, y]] as [number, number][], cls: 'minor' }];
  it('시설 쪽 길가까지의 거리를 잰다', () => { expect(bandGap(road(12), o, { k: 'hydrant', p: at(0, 9) })).toBeGreaterThan(5); expect(bandGap(road(12), o, { k: 'hydrant', p: at(0, 9) })).toBeLessThan(12); });
  it('길가에 닿지 않는 시설에는 설 자리가 없다', () => { expect(bandGap(road(60), o, { k: 'hydrant', p: at(0, 9) })).toBe(Infinity); });
  it('차가 시설의 둘레 안에 서야 첫 화면에 세운다', () => {
    const near = standOf(road(12), [], o, { k: 'hydrant', p: at(0, 9) }), far = standOf(road(24), [], o, { k: 'hydrant', p: at(0, 9) }), house: [number, number][] = [[-9, 0], [9, 0], [9, 14], [-9, 14], [-9, 0]];
    expect([near.ok, near.off < 6]).toEqual([true, true]);
    expect([far.ok, far.off > 6]).toEqual([false, true]);
    expect(standOf(road(12), [house], o, { k: 'hydrant', p: at(0, 9) }).ok).toBe(false);        // 건물 모양 위에 얹히는 자리
  });
  it('띠가 건물 반대편 길에 붙으면 멀다고 나온다', () => { expect(bandGap(road(50), o, { k: 'bus', p: at(0, 14) })).toBeGreaterThan(35); });
});

describe('동네 이름으로 찾기', () => {
  const areas: Parameters<typeof searchAreas>[0] = [['seoul-jung', '서울 중구', 186, ['을지로', '명동', '중구']], ['busan', '부산', 262, ['부산', '남포동']], ['gg-suwon', '경기 수원시', 300, ['수원', '행궁동']]];
  it('부르는 이름으로도 그 지역을 찾는다', () => {
    expect(searchAreas(areas, '을지로')[0][0]).toBe('seoul-jung');
    expect(searchAreas(areas, '수원 맛집')[0][0]).toBe('gg-suwon');
    expect(searchAreas(areas, '스타벅스')).toEqual([]);
  });
});
