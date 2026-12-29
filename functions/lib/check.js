const { Timestamp, FieldValue } = require('firebase-admin/firestore');
const { staffId, ipId } = require('./hash');

const MIN = 60_000;

// 명단에 없는 번호를 조회한 횟수만 셉니다. 정상 대상자는 제한에 걸리지 않습니다.
const LIMITS = {
  client: { max: 30, windowMs: 10 * MIN },
  peer: { max: 300, windowMs: 10 * MIN },
  global: { max: 1000, windowMs: 60 * MIN },
};

// X-Forwarded-For의 첫 값은 사용자가 위조할 수 있고, 마지막 값은 구글이 붙이는 실제 접속 주소입니다.
// 첫 값에는 낮은 한도를, 마지막 값에는 높은 한도를 함께 걸어 위조로 우회하지 못하게 합니다.
function addresses(forwardedFor, fallback) {
  const list = String(forwardedFor || '').split(',').map((s) => s.trim()).filter(Boolean);
  return { client: list[0] || fallback || 'unknown', peer: list.at(-1) || fallback || 'unknown' };
}

async function checkStaffNo({ db, key, staffNo, client, peer, now = Date.now() }) {
  const bucket = (kind, id) => {
    const { max, windowMs } = LIMITS[kind];
    const start = Math.floor(now / windowMs) * windowMs;
    return { ref: db.doc(`rateLimits/${kind}_${id}_${start}`), max, end: start + windowMs };
  };
  const buckets = [
    bucket('client', ipId(key, client)),
    bucket('peer', ipId(key, peer)),
    bucket('global', 'all'),
  ];
  const staffRef = db.doc(`eligibleStaff/${staffId(key, staffNo)}`);

  return db.runTransaction(async (tx) => {
    const [staff, ...counts] = await tx.getAll(staffRef, ...buckets.map((b) => b.ref));

    const blocked = buckets.filter((b, i) => (counts[i].get('misses') || 0) >= b.max);
    if (blocked.length) {
      return { status: 'limited', retryAfter: Math.ceil((Math.max(...blocked.map((b) => b.end)) - now) / 1000) };
    }
    if (staff.exists) return { status: 'eligible' };

    for (const b of buckets) {
      tx.set(b.ref, {
        misses: FieldValue.increment(1),
        expireAt: Timestamp.fromMillis(b.end + 60 * MIN),
      }, { merge: true });
    }
    return { status: 'not_eligible' };
  });
}

module.exports = { checkStaffNo, addresses, LIMITS };
