// 지도의 생김새: 색, 차의 그림과 크기, 먼 곳을 옅게 하는 정도. 실제 지도(DoorMap)와 첫 화면의 밑그림(tools/scene.ts)이 같은 값을 써서, 밑그림 위에 지도가 떠도 달라지지 않는다.
export const C = { land: '#ECEEF1', road: '#FFFFFF', edge: '#D9DCE1', roof: '#FBFCFD', block: '#DCE1E8', haze: '#F1F3F6', wall: '#D3D7DD', water: '#D8E3EE', green: '#E1EAE2', zone: '#F23F3A', zoneEdge: '#D92D20', lot: '#06B85C', lotFill: '#BFEBD2', lotInk: '#087F47', car: '#2F6BFF', shop: '#C3CAD4', shopTop: '#9DA9B9', text: '#6B7078', curb: '#FFC400', curbEdge: '#A87400' };
export const VEIL = { clear: 26, fade: 40, steps: 9, dim: 0.085 };   // 가게와 차에서 clear(m)까지는 그대로, 거기서 fade(m)에 걸쳐 옅어진다. 흰 막 steps장을 겹친다
export const RING = { fill: 0.2, line: 0.9, width: 1.5 };              // 차가 선 금지 구역의 둘레(소방시설 5m, 버스정류소 10m …)를 빨간 원으로 깐다
export const HOME = 27, NEARBY = 34;                                   // HOME: 첫 화면에서 가게 사방 몇 m를 보여 주는가. NEARBY: 지도에 손대기 전에는 가게에서 이만큼(m) 안의 금지 구역과 황색선만 그린다
export const CAR_LEN = 9;                        // 지도에 그리는 차의 길이(m). 실제의 두 배쯤이고 지도를 키우면 함께 커진다
export const CHIPS = 52;                         // 지도 위쪽의 단추가 차지하는 높이(px)
// 위에서 본 차. 머리가 위(북쪽)를 본다. 크기는 CSS가 정한다.
export const CAR = '<svg viewBox="0 0 28 52" aria-hidden="true">'
  + '<rect x="0.4" y="15.5" width="3.4" height="2.6" rx="1.2" fill="#1B49C9"/><rect x="24.2" y="15.5" width="3.4" height="2.6" rx="1.2" fill="#1B49C9"/>'
  + '<rect x="2.5" y="1.2" width="23" height="49.6" rx="8.5" fill="#2F6BFF" stroke="#1B49C9" stroke-width="1.2"/>'
  + '<path d="M6 16.2Q14 12.4 22 16.2L20.4 22.6Q14 21 7.6 22.6Z" fill="#101D40"/>'
  + '<path d="M7.6 37.4Q14 38.8 20.4 37.4L21.8 42.4Q14 44.8 6.2 42.4Z" fill="#101D40"/>'
  + '<rect x="7.4" y="22.4" width="13.2" height="15.2" rx="3" fill="#5B8DFF"/>'
  + '<rect class="lamp" x="5.4" y="2.6" width="5.4" height="2.2" rx="1.1" fill="#EAF1FF"/><rect class="lamp" x="17.2" y="2.6" width="5.4" height="2.2" rx="1.1" fill="#EAF1FF"/>'
  + '<rect class="lamp" x="5.4" y="47.2" width="5.4" height="2" rx="1" fill="#FF6B66"/><rect class="lamp" x="17.2" y="47.2" width="5.4" height="2" rx="1" fill="#FF6B66"/>'
  + '<g class="who" style="display:none"><ellipse rx="4.8" ry="2.9" fill="#FF8A3D" stroke="#C25A1B" stroke-width="0.6"/><circle r="2.9" fill="#3A2A1E"/></g>'
  + '</svg>';
