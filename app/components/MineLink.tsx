'use client';
// 첫 화면 오른쪽 위의 [내 딱지]. 넘겨서 모은 딱지가 몇 장인지 함께 보여 준다.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getWon } from '@/lib/local';
import { Icon } from './ui';

export default function MineLink() {
  const [many, setMany] = useState(0);
  useEffect(() => {
    const read = () => setMany(getWon().length);
    read();
    window.addEventListener('ddakji', read);
    return () => window.removeEventListener('ddakji', read);
  }, []);
  return <Link href="/saved/" className="mine">{many ? `내 딱지 ${many}장` : '내 딱지'}<Icon name="bookmark" size={20} /></Link>;
}
