'use client';
// 지역 화면의 맨 위 줄. 오른쪽의 [우리 동네로 정하기]를 누르면 첫 화면에 날마다 그 동네의 새 딱지가 붙는다. 정한 동네는 이 기기에만 둔다.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getRegions, toggleRegion } from '@/lib/local';
import { Back } from './Back';
import { Icon } from './ui';

export default function RegionTop({ slug, name, week, hood }: { slug: string; name: string; week: string; hood: boolean }) {
  const [on, setOn] = useState(false), [said, setSaid] = useState('');
  useEffect(() => { setOn(getRegions().some(r => r.slug === slug)); setSaid(''); }, [slug]);
  const pick = () => { const now = toggleRegion({ slug, name, seen: week }); setOn(now); setSaid(now ? '이제 첫 화면에 날마다 이 동네의 새 딱지가 붙어요.' : '우리 동네에서 뺐어요.'); };
  return (<>
    <div className="top">
      <Back />
      <span className="top-r">
        {hood && <button className="mine hood" aria-pressed={on} onClick={pick}><Icon name={on ? 'check' : 'bookmark'} size={20} />{on ? '우리 동네' : '우리 동네로 정하기'}</button>}
        <Link href="/search/" aria-label="가게 이름으로 찾기"><Icon name="search" /></Link>
      </span>
    </div>
    <p className="old" role="status" hidden={!said}>{said}</p>
  </>);
}
