// 수집만: node scripts/collect.mjs   (키는 환경 변수 GENRANK_API_KEY. 원본 폴더는 raw/ 또는 GENRANK_RAW_DIR)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collect } from './lib/collector.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
try {
  await collect({ root, key: process.env.GENRANK_API_KEY, rawDir: path.resolve(root, process.env.GENRANK_RAW_DIR || 'raw') });
} catch (e) {
  console.error(`수집 실패: ${e.message}`);
  process.exitCode = 1;
}
