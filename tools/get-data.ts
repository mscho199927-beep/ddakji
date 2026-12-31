// 공공 자료로 미리 구워 둔 묶음 파일을 받아 제자리에 푼다. 이것만 있으면 API 키 없이도 저장소에 든 주별 자료로 사이트를 만들 수 있다.
// 쓰는 법: npm run data        (이 저장소의 Release data-{판}에서 site.zip 102MB와 build.zip 36MB를 받는다. 이미 있으면 건너뛴다)
import { createWriteStream, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import yauzl from 'yauzl';
import { BAKED_BUILD, BAKED_SITE, DATA_TAG, RAW, mb } from './lib';

const FROM = process.env.DATA_FROM || `https://github.com/mscho199927-beep/ddakji/releases/download/data-${DATA_TAG}`;

const unzip = (zip: string, to: string) => new Promise<number>((done, fail) => {
  yauzl.open(zip, { lazyEntries: true }, (err, z) => {
    if (err) return fail(err);
    let n = 0;
    z.on('error', fail); z.on('end', () => done(n)); z.readEntry();
    z.on('entry', e => {
      if (e.fileName.endsWith('/')) return z.readEntry();
      z.openReadStream(e, (bad, from) => {
        if (bad) return fail(bad);
        pipeline(from, createWriteStream(join(to, basename(e.fileName)))).then(() => { n++; z.readEntry(); }, fail);      // 묶음 파일은 폴더 없이 들어 있다
      });
    });
  });
});

for (const [name, to, sign] of [['site.zip', BAKED_SITE, 'shops.pack'], ['build.zip', BAKED_BUILD, 'addr.pack']]) {
  if (existsSync(join(to, sign))) { console.log(`- ${name}: 이미 받아 두었다`); continue; }
  const zip = join(RAW, 'dl', name);
  mkdirSync(join(RAW, 'dl'), { recursive: true }); mkdirSync(to, { recursive: true });
  const res = await fetch(`${FROM}/${name}`);
  if (!res.ok || !res.body) { console.error(`- ${name}: 받지 못했다 (${res.status}). 잠시 뒤에 다시 하거나 ${FROM}/${name} 을 직접 받아 ${to} 에 푼다`); process.exit(1); }
  await pipeline(Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]), createWriteStream(zip));
  const size = statSync(zip).size, files = await unzip(zip, to);
  rmSync(zip);
  console.log(`- ${name}: ${mb(size)}를 받아 파일 ${files}개를 풀었다`);
}
