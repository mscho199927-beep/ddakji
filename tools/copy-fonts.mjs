// 꾸밈 파일(app/globals.css)과 Pretendard 글꼴을 public/ 으로 옮긴다. 짓기 전에 저절로 돈다.
// 꾸밈 파일은 첫 화면의 HTML에 그대로 들어가고, 나머지 화면은 /phone.css 로 받는다.
// 글꼴은 사이트 안에 둔다. 방문자의 브라우저가 다른 도메인에서 글꼴을 받지 않게 하려는 것이다.
// 글자 묶음별로 나뉜 woff2 92개와 그 CSS를 public/fonts/pretendard/ 로 옮긴다. 쓰는 글자가 든 묶음만 내려받게 된다.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const from = join(root, 'node_modules', 'pretendard', 'dist', 'web', 'variable');
const to = join(root, 'public', 'fonts', 'pretendard');
if (!existsSync(from)) { console.log('pretendard 패키지가 없다. npm install 을 먼저 돌린다.'); process.exit(1); }
mkdirSync(to, { recursive: true });
cpSync(join(from, 'pretendardvariable-dynamic-subset.css'), join(to, 'pretendard.css'));
cpSync(join(from, 'woff2-dynamic-subset'), join(to, 'woff2-dynamic-subset'), { recursive: true });
cpSync(join(root, 'app', 'globals.css'), join(root, 'public', 'phone.css'));
console.log('글꼴과 꾸밈 파일을 옮겼다:', to);
