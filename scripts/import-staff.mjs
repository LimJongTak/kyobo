// 엑셀 명단을 Firestore와 맞춥니다. 사번 원문은 저장하지도 출력하지도 않습니다.
//   node scripts/import-staff.mjs "<명단.xlsx>" --project <프로젝트ID> [--apply] [--force]
// --apply가 없으면 바뀔 건수만 보여줍니다.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { readSheet } from 'read-excel-file/node';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const { STAFF_NO, staffId } = createRequire(import.meta.url)('../functions/lib/hash.js');
const { values: opt, positionals: [file] } = parseArgs({
  allowPositionals: true,
  options: { project: { type: 'string' }, apply: { type: 'boolean' }, force: { type: 'boolean' } },
});
const fail = (msg) => { console.error(`중단: ${msg}`); process.exit(1); };
if (!file || !opt.project) fail('엑셀 경로와 --project가 필요합니다.');

const [header, ...rows] = await readSheet(file);
const col = header.findIndex((h) => String(h ?? '').includes('사번'));
if (col < 0) fail("첫 행에 '사번'이 들어간 열이 없습니다.");

const numbers = new Set();
const badRows = [];
rows.forEach((row, i) => {
  if (row.every((c) => c === null)) return;
  const value = String(row[col] ?? '').trim();
  if (STAFF_NO.test(value)) numbers.add(value); else badRows.push(i + 2);
});
if (badRows.length) fail(`6~7자리 숫자가 아닌 행이 있습니다: ${badRows.slice(0, 20).join(', ')}`);
if (!numbers.size) fail('사번이 한 건도 없습니다.');

const emulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const key = process.env.STAFF_PEPPER || (emulator ? fail('STAFF_PEPPER가 필요합니다.') : execFileSync(
  'gcloud', ['secrets', 'versions', 'access', 'latest', '--secret=STAFF_PEPPER', `--project=${opt.project}`],
  { encoding: 'utf8', shell: process.platform === 'win32' },
).trim());
if (!key || key.length < 32) fail('STAFF_PEPPER가 비어 있거나 너무 짧습니다.');

initializeApp({ projectId: opt.project, ...(emulator ? {} : { credential: applicationDefault() }) });
const db = getFirestore();
const staff = db.collection('eligibleStaff');

const wanted = new Set([...numbers].map((n) => staffId(key, n)));
const existing = new Set((await staff.listDocuments()).map((d) => d.id));
const add = [...wanted].filter((id) => !existing.has(id));
const remove = [...existing].filter((id) => !wanted.has(id));
console.log(`엑셀 ${wanted.size}건 / 기존 ${existing.size}건 → 추가 ${add.length}건, 삭제 ${remove.length}건`);

if (!opt.apply) {
  console.log('미리보기입니다. 반영하려면 --apply를 붙이세요.');
} else {
  if (remove.length > existing.size * 0.2 && !opt.force) {
    fail('기존 명단의 20% 넘게 삭제됩니다. 파일이 맞는지 확인하고, 맞으면 --force를 붙이세요.');
  }
  const importedAt = Timestamp.now();
  const ops = [
    ...add.map((id) => (b) => b.set(staff.doc(id), { importedAt })),
    ...remove.map((id) => (b) => b.delete(staff.doc(id))),
  ];
  for (let i = 0; i < ops.length; i += 400) {
    const batch = db.batch();
    ops.slice(i, i + 400).forEach((op) => op(batch));
    await batch.commit();
  }
  console.log(`반영 완료. 현재 ${(await staff.count().get()).data().count}건`);
}
