// 빌드 결과물(app/out)을 내 컴퓨터에서 열어 본다. 묶음 파일을 읽으려면 범위 요청(Range)이 되어야 해서 따로 둔다.
// 쓰는 법: node tools/serve-out.mjs [포트]      BASE_PATH 가 있으면 그 주소 아래에 얹는다
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..', 'app', 'out');
const base = process.env.BASE_PATH || '';
const port = +(process.argv[2] || 4173);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.xml': 'application/xml', '.pack': 'application/octet-stream', '.ics': 'text/calendar' };

createServer((req, res) => {
  let path = decodeURIComponent((req.url || '/').split('?')[0]);
  if (base) { if (!path.startsWith(base)) { res.writeHead(302, { Location: base + '/' }).end(); return; } path = path.slice(base.length) || '/'; }
  let file = normalize(join(root, path));
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { file = join(root, '404.html'); res.statusCode = 404; }
  const size = statSync(file).size, type = TYPES[extname(file)] || 'application/octet-stream';
  const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  if (m) {
    const start = +m[1], end = m[2] ? Math.min(+m[2], size - 1) : size - 1;
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes' });
    createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(res.statusCode, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
    createReadStream(file).pipe(res);
  }
}).listen(port, () => console.log(`http://localhost:${port}${base}/`));
