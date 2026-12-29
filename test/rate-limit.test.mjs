// e2e 테스트와 동시에 돌 수 있도록 별도 프로젝트(데이터 공간)를 씁니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { checkStaffNo, addresses, LIMITS } = require('./lib/check.js');

test('주소를 위조해도 실제 접속 주소 기준으로 막힌다', async () => {
  initializeApp({ projectId: 'demo-limits' });
  const db = getFirestore();
  for (const d of await db.collection('rateLimits').listDocuments()) await d.delete();

  const now = Date.now();
  const seen = [];
  for (let i = 0; i <= LIMITS.peer.max; i++) {
    const who = addresses(`10.0.${i >> 8}.${i & 255}, 198.51.100.7`);
    seen.push((await checkStaffNo({ db, key: 'k'.repeat(40), staffNo: String(800000 + i), ...who, now })).status);
  }
  assert.equal(seen.filter((s) => s === 'not_eligible').length, LIMITS.peer.max);
  assert.equal(seen.at(-1), 'limited');
});
