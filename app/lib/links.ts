// 주소 만들기. 우리 사이트 안의 주소, GenRank.com 원본 주소, 바깥 서비스로 가는 링크.
import type { StoreLine } from './site';

export const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
export const DATA_TAG = process.env.NEXT_PUBLIC_DATA_TAG || '20260930';
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '');   // 사이트의 정식 주소. 저장소 이름까지 든다 (https://…github.io/ddakji)

export const dataUrl = (file: string) => `${BASE}/data/${file}`;                 // 주마다 굽는 자료
export const packUrl = (file: string) => `${BASE}/data/${DATA_TAG}/${file}`;     // 분기에 한 번 굽는 묶음 파일

// 가게 화면. 정적 페이지가 있으면 /e/{slug}/, 없으면 /s/?e={slug}
export const storePath = (s: Pick<StoreLine, 'slug' | 'page'>) => (s.page ? `/e/${encodeURIComponent(s.slug)}/` : `/s/?e=${encodeURIComponent(s.slug)}`);
export const shopPath = (name: string, lng: number, lat: number, sgg?: number | string) => `/s/?n=${encodeURIComponent(name)}&x=${lng}&y=${lat}${sgg ? `&g=${sgg}` : ''}`;
export const qPath = (slug: string) => `/q/${encodeURIComponent(slug)}/`;
export const rPath = (slug: string) => `/r/${encodeURIComponent(slug)}/`;
export const cPath = (key: string) => `/c/${encodeURIComponent(key)}/`;

// 보낸 딱지: 가게 주소에 받은 것이라는 표시와 약속 시간만 붙인다. 이름이나 연락처는 담지 않는다.
export const sentPath = (path: string, when: string) => `${path}${path.includes('?') ? '&' : '?'}sent=1&d=${when}`;

// GenRank.com의 원본 페이지. 목록 주소가 아니라 그 가게, 그 질문으로 보낸다.
export const genrankEntity = (slug: string) => `https://www.genrank.com/ko-kr/e/${encodeURIComponent(slug)}`;
export const genrankQuestion = (slug: string) => `https://www.genrank.com/ko-kr/q/${encodeURIComponent(slug)}`;
export const genrankPlace = (leaf: string, region: string) => `https://www.genrank.com/ko-kr/c/${encodeURIComponent(leaf)}/r/${encodeURIComponent(region)}`;   // 그 지역, 그 업종의 순위
export const genrankRegional = (leaf: string) => `https://www.genrank.com/ko-kr/c/${leaf}#regions`;                                                              // 그 업종을 지역별로 물은 질문의 목록
export const GENRANK_REGIONS = 'https://www.genrank.com/ko-kr/r';                                  // 지역 지수
export const GENRANK = 'https://www.genrank.com/ko-kr';

// 카카오맵 길찾기. 링크만 걸고 API는 부르지 않는다.
export const kakaoRoute = (name: string, lng: number, lat: number) => `https://map.kakao.com/link/to/${encodeURIComponent(name)},${lat},${lng}`;
export const kakaoMap = (name: string, lng: number, lat: number) => `https://map.kakao.com/link/map/${encodeURIComponent(name)},${lat},${lng}`;

// 캘린더: 알려 줄 때(가기 전날 저녁 8시)에 30분짜리 일정을 넣는다
function stamp(d: Date) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
export function calendar(title: string, details: string, url: string, when: Date, now = Date.now()) {
  const start = new Date(when), end = new Date(when.getTime() + 30 * 60000);
  const google = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${stamp(start)}/${stamp(end)}&details=${encodeURIComponent(`${details}\n${url}`)}`;
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ddakji//KO', 'BEGIN:VEVENT', `UID:${stamp(start)}-${Math.abs(hash(title))}@ddakji`, `DTSTAMP:${stamp(new Date(now))}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${title.replace(/[,;]/g, ' ')}`, `DESCRIPTION:${details.replace(/[,;]/g, ' ').replace(/\n/g, '\\n')}`, `URL:${url}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:주차할 곳 확인', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return { google, ics };
}
function hash(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

export const absolute = (path: string) => `${SITE_URL || (typeof location !== 'undefined' ? location.origin + BASE : BASE)}${path}`;
