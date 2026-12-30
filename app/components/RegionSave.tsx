'use client';
// 지역 저장 단추. 저장한 지역은 기기에만 둔다.
import { useEffect, useState } from 'react';
import { getRegions, toggleRegion } from '@/lib/local';
import { Icon } from './ui';

export default function RegionSave({ slug, name, week }: { slug: string; name: string; week: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(getRegions().some(r => r.slug === slug)); }, [slug]);
  return (
    <button className="pill" aria-pressed={on} onClick={() => setOn(toggleRegion({ slug, name, seen: week }))}>
      <Icon name={on ? 'check' : 'bookmark'} size={18} />{on ? '저장한 지역' : '이 지역 저장'}
    </button>
  );
}
