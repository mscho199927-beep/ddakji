'use client';
// 지역 화면의 [이 동네 딱지를 날마다 받기]. 누르면 첫 화면에 날마다 그 동네의 새 딱지가 붙는다. 정한 동네는 이 기기에만 둔다.
import { useEffect, useState } from 'react';
import { getRegions, toggleRegion } from '@/lib/local';
import { Icon } from './ui';

export default function RegionSave({ slug, name, week }: { slug: string; name: string; week: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(getRegions().some(r => r.slug === slug)); }, [slug]);
  return (
    <p className="hood"><button className="pill" aria-pressed={on} onClick={() => setOn(toggleRegion({ slug, name, seen: week }))}>
      <Icon name={on ? 'check' : 'bookmark'} size={18} />{on ? '첫 화면에 날마다 이 동네 딱지가 붙어요' : '이 동네 딱지를 날마다 받기'}
    </button></p>
  );
}
