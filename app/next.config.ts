import { join } from 'node:path';
import type { NextConfig } from 'next';

// GitHub Pages는 저장소 이름이 주소에 붙는다(/ddakji). 내 컴퓨터에서는 비워 둔다.
const basePath = process.env.BASE_PATH || '';

const config: NextConfig = {
  output: 'export',            // 모든 페이지를 빌드 때 HTML로 만든다. 서버가 없다
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
  turbopack: { root: join(import.meta.dirname, '..') },
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_DATA_TAG: process.env.DATA_TAG || '20260930',
    NEXT_PUBLIC_SITE_URL: process.env.SITE_URL || '',
  },
};

export default config;
