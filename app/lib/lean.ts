// 휴대폰을 세우는 만큼 지도가 일어서게 할 수 있는가. 첫 화면과 가게 화면의 [입체]가 함께 쓴다.
//   아이폰은 이때 한 번 묻는다. 마우스를 쓰는 기기, 기울기를 못 읽는 기기, 움직임을 줄인 기기에서는 그냥 입체로만 바뀐다.
export async function leanOk(): Promise<boolean> {
  const E = typeof DeviceOrientationEvent === 'undefined' ? null : (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> });
  if (!E || !matchMedia('(pointer: coarse)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try { return !E.requestPermission || (await E.requestPermission()) === 'granted'; } catch { return false; }
}
// 휴대폰이 선 각도(beta, 도)를 지도의 기울기(도)로 바꾼다. 눕혀 들어도 입체로 보이게 30도에서 시작하고, 70도로 세우면 끝까지 일어선다
export const leanPitch = (beta: number) => 30 + Math.max(0, Math.min(1, (beta - 20) / 50)) * 26;
