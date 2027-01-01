import type { MetadataRoute } from 'next';
import { site } from '@/lib/data';
import { BASE, SITE_URL } from '@/lib/links';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const d = site(), root = SITE_URL || 'http://localhost:4173' + BASE;
  const at = (path: string, priority: number) => ({ url: root + path, lastModified: d.week, changeFrequency: 'weekly' as const, priority });
  return [
    at('/', 1), at('/r/', 0.8), at('/method/', 0.6), at('/search/', 0.6),
    ...d.leaves.map(l => at(`/c/${l.key}/`, 0.8)),
    ...d.regions.map(r => at(`/r/${r.slug}/`, 0.8)),
    ...Object.keys(d.weekFacts).map(w => at(`/w/${w}/`, 0.6)),
    ...Object.keys(d.qs).map(q => at(`/q/${encodeURIComponent(q)}/`, 0.7)),
    ...Object.keys(d.stores).map(s => at(`/e/${encodeURIComponent(s)}/`, 0.5)),
  ];
}
