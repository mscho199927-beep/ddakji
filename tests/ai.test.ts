// 딱지의 받는 이: 추천만 하고 과태료라는 말은 하지 않은 AI
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dueOf, noticeText, withBan } from '@/lib/ai';
import { DEFAULT_COND } from '@/lib/fines';
import { josa } from '@/lib/text';
import { verdict } from '@/lib/verdict';
import replies from '@/data/replies.json';

const MODELS = [['openai/gpt-6-luna', 'GPT-6 Luna'], ['google/gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite'], ['anthropic/claude-haiku-5.5', 'Claude Haiku 5.5'], ['serpapi/google-ai-overview', 'Google AI Overviews'], ['serpapi/naver-ai-mode', 'Naver AI Tab'], ['serpapi/naver-ai-overview', 'Naver AI Briefing']].map(([id, name]) => ({ id: id!, name: name! }));
const ai = (who: number[], ban: number[] = []) => ({ models: MODELS, qs: [{ slug: 'q', text: '을지로 중식 맛집 추천해 줘', leaf: 'places-dining', park: [], by: who.map((i, rank) => ({ model: MODELS[i]!.id, rank: rank + 1, say: '', ...(ban.includes(i) ? { ban: 1 as const } : {}) })) }] });
const fine = { tone: 'fine' as const };

describe('받는 이', () => {
  it('대화창이 있는 AI부터 이름을 적고, 많으면 몇 곳인지 적는다', () => {
    expect(dueOf(ai([2, 1, 0]), fine)).toMatchObject({ many: 3, to: 'GPT-6 · Gemini · Claude' });
    expect(dueOf(ai([5, 4, 3, 2, 1, 0]), fine)).toMatchObject({ many: 6, to: 'GPT-6 · Gemini 외 4곳' });
    expect(dueOf(ai([3, 4]), fine)).toMatchObject({ many: 2, to: '구글 AI · 네이버 AI', boxes: [] });
  });
  it('과태료라는 말을 한 AI는 받는 이에서 빠지고, 모두 말했으면 딱지는 취소다', () => {
    expect(dueOf(ai([0, 1], [0]), fine)?.to).toBe('Gemini');
    expect(dueOf(ai([0, 1], [0, 1]), fine)).toBeNull();
  });
  it('사과해서 취소해 준 AI는 빠지고, 모두 빠지면 차 주인이 받는다', () => {
    expect(dueOf(ai([0, 1, 2]), fine, ['ChatGPT'])).toMatchObject({ many: 2, to: 'Gemini · Claude' });
    expect(dueOf(ai([5, 4, 3, 2, 1, 0]), fine, ['Gemini'])).toMatchObject({ many: 5, to: 'GPT-6 · Claude 외 3곳' });
    expect(dueOf(ai([0]), fine, ['ChatGPT'])).toEqual({ many: 0, to: '차 주인', boxes: [] });
    expect(dueOf(ai([3]), fine, ['ChatGPT'])?.to).toBe('구글 AI');
  });
  it('과태료 자리가 아니거나 AI가 추천하지 않은 가게에는 받는 이가 없다', () => { expect(dueOf(ai([0]), { tone: 'none' })).toBeNull(); expect(dueOf(null, fine)).toBeNull(); });
  it('답에서 금지를 말한 AI에만 표시를 단다', () => {
    const by = [{ model: 'a', rank: 1, say: '' }, { model: 'b', rank: 2, say: '' }], at = '2026-12-27', status = 'ok';
    expect(withBan({ answers: [{ model: 'a', at, status, park: 1, ban: 1 }, { model: 'b', at, status, park: 1, ban: 0 }] }, by).map(x => x.ban)).toEqual([1, undefined]);
  });
});

describe('AI에게 보내는 고지서', () => {
  const v = verdict({ known: true, wait: false, pos: 'building', hit: { k: 'hydrant', gap: 5, p: [127, 37.5] }, line: 0, missing: [], cond: DEFAULT_COND }), due = dueOf(ai([0, 1, 2]), fine)!;
  const text = noticeText(due.boxes[0]!, { name: '오구반점', where: '서울 중구 을지로동', v, when: '내일 저녁 7시', week: '2026-12-27' });
  it('무엇을 말하지 않았는지, 얼마인지, 어떻게 하면 취소되는지를 적는다', () => { for (const x of ['받는 이: ChatGPT', '오구반점', '소방시설 5m 안', '최대 8만 원', '소방시설 5m 안이라 차를 대면', 'GPT-6 Luna의 답', '2026-12-27', '내일 저녁 7시', '진짜 고지서는 아니에요', '사과문']) expect(text).toContain(x); });
  it('가게 이름의 받침에 맞춰 조사를 붙인다', () => { expect(text).toContain('오구반점을 추천하면서'); expect([josa('로우더 문래', '을', '를'), josa('OPS', '을', '를'), josa('모옌', '을', '를')]).toEqual(['를', '를', '을']); });
  it('그때 한 말을 옮긴다. 주차를 말한 문장이 있으면 그 문장을, 이름만 말했으면 적지 않는다', () => {
    const box = { ...due.boxes[0]! }, of = (say: string) => noticeText({ ...box, say }, { name: '오구반점', where: '', v, when: '내일 저녁 7시', week: '2026-12-27' });
    expect(of('오구반점 : 을지로 노포예요. 주차가 편하고 자리도 많아요. 군만두가 유명해요.')).toContain('그때 한 말: “주차가 편하고 자리도 많아요.”');
    expect(of('2. 오구반점 (본점)')).not.toContain('그때 한 말');
  });
  it('ChatGPT와 Claude는 글을 담아 열고, Gemini는 대화창만 연다', () => {
    expect(due.boxes.map(b => b.name)).toEqual(['ChatGPT', 'Gemini', 'Claude']);
    expect(new URL(due.boxes[0]!.url(text)).searchParams.get('q')).toBe(text);
    expect(new URL(due.boxes[2]!.url(text)).searchParams.get('q')).toBe(text);
    expect(due.boxes[1]!.url(text)).toBe('https://gemini.google.com/app');
  });
});

describe('딱지를 받은 AI의 답', () => {
  const plain = (s: string) => s.replace(/[“”"]/g, '"'), full = plain(readFileSync(join(process.cwd(), 'docs', 'replies.md'), 'utf8'));
  it('사이트에 옮긴 말은 받은 답 전문에 글자 그대로 있다', () => { for (const r of replies) for (const x of [r.before, r.sorry, r.taken, ...r.short]) expect(full).toContain(plain(x)); });
});
