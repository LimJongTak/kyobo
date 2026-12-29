const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { STAFF_NO } = require('./lib/hash');
const { checkStaffNo, addresses } = require('./lib/check');

initializeApp();
const STAFF_PEPPER = defineSecret('STAFF_PEPPER');
const INITIAL_PASSWORD = defineSecret('INITIAL_PASSWORD');

exports.checkEligibility = onRequest(
  {
    region: 'asia-northeast3',
    secrets: [STAFF_PEPPER, INITIAL_PASSWORD],
    maxInstances: 5,
    memory: '256MiB',
    timeoutSeconds: 15,
    cors: false,
  },
  async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (req.method !== 'POST') return res.set('Allow', 'POST').status(405).json({ error: 'method_not_allowed' });
    if (!req.is('application/json')) return res.status(415).json({ error: 'unsupported_media_type' });

    const staffNo = req.body?.staffNo;
    if (typeof staffNo !== 'string' || !STAFF_NO.test(staffNo)) {
      return res.status(400).json({ error: 'invalid_format' });
    }

    try {
      const result = await checkStaffNo({
        db: getFirestore(),
        key: STAFF_PEPPER.value(),
        staffNo,
        ...addresses(req.get('x-forwarded-for'), req.socket?.remoteAddress),
      });
      if (result.status === 'limited') {
        return res.set('Retry-After', String(result.retryAfter)).status(429)
          .json({ error: 'too_many_requests', retryAfter: result.retryAfter });
      }
      if (result.status === 'eligible') {
        return res.json({ eligible: true, initialPassword: INITIAL_PASSWORD.value() });
      }
      return res.json({ eligible: false });
    } catch (err) {
      // 사번이 로그에 남지 않도록 오류 코드만 기록합니다.
      logger.error('eligibility check failed', { code: err?.code ?? err?.name });
      return res.status(503).json({ error: 'unavailable' });
    }
  },
);
