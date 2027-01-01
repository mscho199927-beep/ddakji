// 지도가 뜨기 전, 그리고 지도를 불러오지 못했을 때 보이는 간단한 그림. 첫 화면의 오늘의 가게는 진짜 길로 그린 밑그림(FirstMap)이 대신 나온다. 가게 앞 길가의 빨간 띠, 그 위에 선 차와 까닭 표시, 대신 댈 주차장을 그린다.
// 실제 지도와 같은 색을 쓴다. 자리는 실제와 다르다.
import { ICONS } from './icons';

// 왜 딱지가 붙는지의 그림. 딱지의 제목(소방시설 5m 안 …)에서 고른다
export const whyIcon = (why: string) => (/소방/.test(why) ? ICONS.hydrant : /버스/.test(why) ? ICONS.bus : /횡단/.test(why) ? ICONS.cross : '');
export default function MiniMap({ name, won, why }: { name: string; won: number; why: string }) {
  const label = name.length > 12 ? name.slice(0, 11) + '…' : name, w = label.length * 13 + 24;
  return (
    <svg className="mm" viewBox="0 0 390 400" preserveAspectRatio="xMidYMin slice" role="img" aria-label={won ? `${name} 앞 길가 그림. 빨간 띠(${why})에 차를 세우면 과태료 ${won}만 원 딱지가 붙어요` : `${name} 둘레 그림`}>
      <rect width="390" height="400" fill="#ECEEF1" />
      <g transform="translate(0 -4) rotate(-7 195 150)">
        <g fill="#FBFCFD" stroke="#D3D7DD"><rect x="20" y="30" width="92" height="88" rx="4" /><rect x="128" y="22" width="106" height="96" rx="4" fill="#C3CAD4" /><rect x="268" y="34" width="150" height="84" rx="4" /><rect x="-30" y="190" width="140" height="110" rx="4" /><rect x="128" y="190" width="100" height="110" rx="4" /><rect x="330" y="190" width="110" height="110" rx="4" /><rect x="-30" y="316" width="258" height="130" rx="4" /><rect x="272" y="316" width="170" height="130" rx="4" /></g>
        <rect x="-60" y="132" width="520" height="44" fill="#fff" stroke="#D9DCE1" /><rect x="240" y="-40" width="20" height="172" fill="#fff" /><rect x="240" y="176" width="20" height="300" fill="#fff" />
        {won > 0 && <rect x="146" y="133" width="88" height="7" rx="1.5" fill="#F23F3A" />}
        <g><rect x="272" y="192" width="44" height="40" rx="7" fill="#BFEBD2" stroke="#06B85C" strokeWidth="2" /><text x="294" y="218" textAnchor="middle" fontSize="18" fontWeight="800" fill="#087F47">P</text></g>
        <g className="mm-car"><rect x="164" y="141" width="46" height="21" rx="8" fill="#2F6BFF" stroke="#1B49C9" /><rect x="176" y="143.5" width="7" height="16" rx="2" fill="#101D40" /><rect x="196" y="143.5" width="6" height="16" rx="2" fill="#101D40" /></g>
      </g>
      <g transform={`translate(${172 - w / 2} 78)`}><rect width={w} height="32" rx="16" fill="#0E0E10" /><text x={w / 2} y="21" textAnchor="middle" fontSize="14" fontWeight="800" fill="#fff">{label}</text></g>
      {won > 0 && <g className="mm-tag" transform="translate(222 112)"><circle cx="16" cy="16" r="15" fill="#F23F3A" stroke="#fff" strokeWidth="2" />{whyIcon(why) && <g transform="translate(7 7) scale(0.75)" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: whyIcon(why) }} />}</g>}
    </svg>
  );
}
