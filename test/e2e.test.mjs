// 에뮬레이터에서 실행합니다: npm test
// 실제 사번은 쓰지 않고 가짜 번호만 넣어 확인합니다.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { staffId } = require('./lib/hash.js');
const { LIMITS } = require('./lib/check.js');

const PROJECT = 'demo-ebook';
const KEY = 'local-test-pepper-0123456789abcdef0123456789';
const SITE = 'http://127.0.0.1:5000';
const DIRECT = `http://127.0.0.1:5001/${PROJECT}/asia-northeast3/checkEligibility`;
let db;

const post = (body, { url = `${SITE}/api/check`, headers = {} } = {}) => fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});
const clearLimits = async () => {
  const docs = await db.collection('rateLimits').listDocuments();
  await Promise.all(docs.map((d) => d.delete()));
};

before(async () => {
  initializeApp({ projectId: PROJECT });
  db = getFirestore();
  for (const n of ['000001', '0000002']) await db.doc(`eligibleStaff/${staffId(KEY, n)}`).set({ test: true });
  await clearLimits();
});

test('대상자는 6자리, 7자리 모두 확인되고 캐시되지 않는다', async () => {
  for (const staffNo of ['000001', '0000002']) {
    const res = await post({ staffNo });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await res.json(), { eligible: true, initialPassword: 'local-test-password' });
  }
});

test('명단에 없으면 비밀번호를 주지 않는다', async () => {
  const res = await post({ staffNo: '000009' });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { eligible: false });
});

test('잘못된 요청은 거절한다', async () => {
  for (const staffNo of ['', '12345', '12345678', '12345a', '000001\n', 1, null, ['000001'], { a: 1 }]) {
    assert.equal((await post({ staffNo })).status, 400, JSON.stringify(staffNo));
  }
  assert.equal((await post('staffNo=000001', { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })).status, 415);
  assert.equal((await fetch(`${SITE}/api/check`)).status, 405);
});

test('브라우저가 Firestore를 직접 읽거나 쓸 수 없다', async () => {
  const base = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
  assert.equal((await fetch(`${base}/eligibleStaff`)).status, 403);
  assert.equal((await fetch(`${base}/eligibleStaff/${staffId(KEY, '000001')}`)).status, 403);
  assert.equal((await fetch(`${base}/rateLimits`)).status, 403);
  const write = await fetch(`${base}/eligibleStaff?documentId=x`, { method: 'POST', body: '{"fields":{}}' });
  assert.equal(write.status, 403);
});

test('같은 곳에서 계속 틀리면 막히고, 막힌 동안은 대상자 여부도 알 수 없다', async () => {
  await clearLimits();
  const headers = { 'X-Forwarded-For': '203.0.113.5' };
  for (let i = 0; i < LIMITS.client.max; i++) {
    assert.equal((await post({ staffNo: String(900000 + i) }, { url: DIRECT, headers })).status, 200);
  }
  const res = await post({ staffNo: '000001' }, { url: DIRECT, headers });
  assert.equal(res.status, 429);
  assert.ok(Number(res.headers.get('retry-after')) > 0);
  await clearLimits();
});
