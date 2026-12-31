// API를 부르지 않고 data/에서 화면만 만든다: node scripts/build.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite } from './lib/site.mjs';

console.log(buildSite({ root: path.join(path.dirname(fileURLToPath(import.meta.url)), '..') }));
