const { createHmac } = require('node:crypto');

const STAFF_NO = /^\d{6,7}$/;

// 6~7자리 숫자는 단순 해시로는 금방 역산되므로, 비밀키를 섞은 HMAC을 씁니다.
// 접두어(staff/ip)로 용도를 나눠 서로 다른 값이 섞이지 않게 합니다.
const hmac = (key, scope, value) => createHmac('sha256', key).update(`${scope}:${value}`).digest('hex');

const staffId = (key, staffNo) => hmac(key, 'staff', staffNo);
const ipId = (key, ip) => hmac(key, 'ip', ip).slice(0, 32);

module.exports = { STAFF_NO, staffId, ipId };
