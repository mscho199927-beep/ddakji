// 느릴 때, 못 받았을 때, 결과가 없을 때 화면에 나오는 말과 그때를 정하는 시계. 화면마다 흩어 두지 않고 이 파일에 모은다.
//   3초가 넘으면 느리다고 알리고, 15초가 넘거나 실패하면 [다시 불러오기]를 보여 준다. 글로 된 판정과 길찾기는 그동안에도 그대로 쓸 수 있다.
export const SLOW_MS = 3000, STOP_MS = 15000;

export const SAY = {
  mapSlow: '지도를 받는 중이에요. 연결이 느려 조금 걸려요.',
  mapFail: '지도를 불러오지 못했어요.',
  mapFailMore: '딱지는 그대로 넘길 수 있어요.',
  listWait: '가게를 찾는 중이에요',
  listSlow: '연결이 느려 조금 걸려요. 가게를 찾는 중이에요.',
  listFail: '가게 목록을 불러오지 못했어요',
  none: (q: string) => `‘${q}’ 가게를 찾지 못했어요`,
  noneMore: '이름의 앞부분으로 찾아요. 지역을 고르면 이름 일부로도 찾을 수 있어요.',
  nearNone: '가까운 곳에 AI가 추천한 가게가 없어요. 지역을 골라 보세요.',
  nearDenied: '위치를 쓸 수 없어요. 브라우저에서 위치를 허용하거나 지역을 골라 주세요.',
  nearFail: '위치를 찾지 못했어요. 다시 해 보거나 지역을 골라 주세요.',
  gone: '그 가게를 이번 주 자료에서 찾지 못했어요. 오늘의 가게 딱지를 보여 드려요.',
  noLot: '600m 안에 공공 자료에 있는 주차장이 없어요.',
  noLotData: '이 지역은 주차장 자료가 올라와 있지 않아요.',
  stale: (week: string) => `GenRank.com의 새 측정을 아직 받지 못했어요. ${+week.slice(5, 7)}월\u00a0${+week.slice(8, 10)}일에 받아 둔 답으로 보여 드려요.`,
  crash: '화면을 그리다가 멈췄어요',
  again: '다시 불러오기',
} as const;

// 측정은 매주 일요일이고 며칠 뒤에 올라온다. 12일이 지났으면 새 주를 받지 못한 것이다.
export const isStale = (week: string, now = Date.now()) => now - Date.parse(`${week}T00:00:00+09:00`) > 12 * 86400000;

// 일을 지켜보는 시계. 3초가 넘으면 onSlow를 부르고, 15초가 넘으면 그만둔다.
export function watch<T>(work: Promise<T>, onSlow: () => void, slow = SLOW_MS, stop = STOP_MS): Promise<T> {
  return new Promise<T>((ok, no) => {
    const a = setTimeout(onSlow, slow), b = setTimeout(() => { clearTimeout(a); no(new Error('timeout')); }, stop);
    const end = () => { clearTimeout(a); clearTimeout(b); };
    work.then(v => { end(); ok(v); }, e => { end(); no(e); });
  });
}
