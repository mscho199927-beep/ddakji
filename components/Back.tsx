'use client';
// 뒤로 가기. 사이트 안에서 옮겨 왔으면 바로 앞 화면으로, 바깥에서 곧장 들어왔으면 정해 둔 화면으로 간다.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { Icon } from './ui';

let moves = 0;                                   // 이 탭에서 사이트 안을 옮겨 다닌 횟수
export function NavCount() {
  const path = usePathname();
  useEffect(() => { moves++; }, [path]);
  return null;
}
export function Back({ to = '/', label = '뒤로' }: { to?: string; label?: string }) {
  return <Link href={to} aria-label={label} onClick={e => { if (moves > 1) { e.preventDefault(); history.back(); } }}><Icon name="back" /></Link>;
}
