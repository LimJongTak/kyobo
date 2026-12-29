const $ = (id) => document.getElementById(id);
const form = $('form');
const input = $('staffNo');
const button = $('submit');
const result = $('result');
const passwordSlots = document.querySelectorAll('[data-password]');
const passwordHint = passwordSlots[0].textContent;

const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });

function show(kind, title, body, extra) {
  result.dataset.kind = kind;
  result.replaceChildren(el('strong', title), el('p', body), ...(extra ? [extra] : []));
}

function setPassword(value) {
  passwordSlots.forEach((slot) => { slot.textContent = value || passwordHint; });
}

function loginInfo(password) {
  const list = el('dl', '');
  list.className = 'login';
  for (const [term, value] of [['아이디', '사번'], ['비밀번호', password]]) {
    const row = el('div', '');
    row.append(el('dt', term), el('dd', value));
    list.append(row);
  }
  return list;
}

function reset() {
  input.removeAttribute('aria-invalid');
  delete result.dataset.kind;
  result.replaceChildren();
  setPassword('');
}

input.addEventListener('input', () => {
  input.value = input.value.replace(/\D/g, '');
  reset();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  const staffNo = input.value.trim();
  reset();
  if (!/^\d{6,7}$/.test(staffNo)) {
    input.setAttribute('aria-invalid', 'true');
    show('error', '사번을 다시 확인해 주세요', '사번은 숫자 6~7자리입니다.');
    input.focus();
    return;
  }

  button.disabled = true;
  input.readOnly = true;
  button.textContent = '확인 중';
  try {
    const res = await fetch('/api/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ staffNo }),
      signal: AbortSignal.timeout(20000),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.eligible === true) {
      setPassword(data.initialPassword);
      show('yes', '이용 대상자입니다', '아래 정보로 로그인한 뒤 전자책을 이용하세요.', loginInfo(data.initialPassword));
    } else if (res.ok && data.eligible === false) {
      show('no', '이용 대상자 명단에 없습니다', '사번을 맞게 입력했다면 AI인재양성부트캠프사업단에 문의해 주세요.');
    } else if (res.status === 429) {
      const minutes = Math.max(1, Math.ceil((data.retryAfter || 600) / 60));
      show('error', '조회 횟수를 초과했습니다', `약 ${minutes}분 뒤에 다시 시도해 주세요.`);
    } else {
      throw new Error('unavailable');
    }
  } catch {
    show('error', '지금은 조회할 수 없습니다', '인터넷 연결을 확인하고 잠시 뒤 다시 시도해 주세요.');
  } finally {
    button.disabled = false;
    input.readOnly = false;
    button.textContent = '조회하기';
  }
});

const tabs = ['pc', 'mobile'].map((name) => ({ tab: $(`tab-${name}`), panel: $(`panel-${name}`) }));
function selectTab(index, focus) {
  tabs.forEach(({ tab, panel }, i) => {
    tab.setAttribute('aria-selected', String(i === index));
    tab.tabIndex = i === index ? 0 : -1;
    panel.hidden = i !== index;
  });
  if (focus) tabs[index].tab.focus();
}
tabs.forEach(({ tab }, i) => {
  tab.addEventListener('click', () => selectTab(i));
  tab.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') selectTab(1 - i, true);
  });
});
document.querySelector('.tabs').hidden = false;
selectTab(matchMedia('(max-width: 900px)').matches ? 1 : 0);
