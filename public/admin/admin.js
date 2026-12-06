const $ = (selector) => document.querySelector(selector);
const rootUrl = new URL('../../', import.meta.url);
const apiUrl = new URL('api/', rootUrl);
const labels = { project: '프로젝트', certification: '자격증', experience: '회사 경력' };
const state = { type: 'project', items: [], selected: null, baseline: '', dirty: false, busy: false, loading: false, authenticated: false, editorOpen: false, loadId: 0 };
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('portfolio-updates') : null;
class RequestError extends Error { constructor(message, status) { super(message); this.status = status; } }

async function request(endpoint, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(new URL(endpoint, apiUrl), { ...options, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...options.headers }, signal: controller.signal });
    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await response.json().catch(() => ({})) : {};
    if (!response.ok) {
      let message = typeof payload.message === 'string' ? payload.message : typeof payload.error === 'string' ? payload.error : '';
      if (response.status === 503) message = '관리자 서비스 설정이 필요합니다. 설정을 마친 뒤 다시 시도해주세요.';
      else if (response.status === 404 || !contentType.includes('application/json')) message = '관리자 서버에 연결할 수 없습니다. 관리자 기능을 지원하는 사이트 주소에서 다시 열어주세요.';
      else if (response.status === 409) message = '다른 곳에서 이 항목이 변경되었어요. 입력한 내용은 그대로 유지됩니다. 내용을 별도로 복사한 뒤 목록을 새로고침해 최신 내용을 확인해주세요.';
      else if (response.status === 429) message = '잠시 요청이 많아요. 조금 기다린 뒤 다시 시도해주세요.';
      throw new RequestError(message || '요청을 처리하지 못했어요. 잠시 후 다시 시도해주세요.', response.status);
    }
    if (response.status === 204) return {};
    if (!contentType.includes('application/json')) throw new RequestError('관리자 서버에 연결할 수 없습니다. 관리자 기능을 지원하는 사이트 주소에서 다시 열어주세요.', 404);
    return payload;
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(error.name === 'AbortError' ? '연결에 시간이 걸리고 있어요. 저장 여부를 확인한 뒤 다시 시도해주세요.' : '관리자 서버에 연결할 수 없습니다. 인터넷 연결과 사이트 주소를 확인해주세요.', 0);
  } finally { clearTimeout(timer); }
}
function textElement(tag, text, className) { const el = document.createElement(tag); el.textContent = text; if (className) el.className = className; return el; }
function notice(message = '', isError = false) { const el = $('#workspace-status'); el.textContent = message; el.hidden = !message; el.classList.toggle('error-notice', isError); }
function formError(message = '') { $('#form-error').textContent = message; $('#form-error').hidden = !message; }
function syncDisabled() { const disabled = state.busy || state.loading; $('#editor-fields').disabled = disabled; for (const el of document.querySelectorAll('[data-type], #new-item, #reload-list, #logout, .record-button')) el.disabled = disabled; }
function setBusy(busy) { state.busy = busy; syncDisabled(); $('#save-item').textContent = busy ? '저장 중…' : '저장'; }
function canLeave() { return !state.dirty || window.confirm('저장하지 않은 변경 내용이 있어요. 변경 내용을 버리고 이동할까요?'); }
function showLogin(message = '') { state.authenticated = false; $('#connection').hidden = true; $('#workspace').hidden = true; $('#logout').hidden = true; $('#login-panel').hidden = false; $('#login-error').textContent = message; $('#login-error').hidden = !message; }
function showWorkspace() { state.authenticated = true; $('#connection').hidden = true; $('#login-panel').hidden = true; $('#workspace').hidden = false; $('#logout').hidden = false; $('#password').value = ''; }
function handleFailure(error, target = 'workspace') {
  if (error.status === 401) { showLogin('로그인이 만료되었어요. 다시 로그인하면 작성 중인 내용을 이어갈 수 있어요.'); $('#password').focus(); }
  else if (target === 'form') formError(error.message);
  else notice(error.message, true);
}

const fieldDefinitions = {
  project: [
    { name: 'title', label: '프로젝트명', required: true, placeholder: '예: 오늘은 적셔?', max: 160 },
    { name: 'role', label: '주요 역할', required: true, multiline: true, placeholder: '직접 맡은 역할과 기여를 적어주세요.', max: 2000 },
    { name: 'period', label: '개발 기간', required: true, placeholder: '예: 2026.06 ~ 2026.09 · 진행 중', max: 100 },
    { name: 'stack', label: '주요 개발 스킬', required: true, placeholder: '예: React, TypeScript, Fastify', hint: '쉼표로 구분해 최대 24개를 입력해주세요. 스킬 하나당 80자까지 입력할 수 있어요.', maxItems: 24, itemMax: 80 },
    { name: 'impact', label: '성과 및 기대효과', required: true, multiline: true, placeholder: '확인한 성과와 앞으로 기대하는 효과를 구분해 적어주세요.', max: 6000 }
  ],
  certification: [
    { name: 'name', label: '자격증명', required: true, placeholder: '예: 정보처리기사', max: 160 },
    { name: 'issuer', label: '발급 기관', required: true, placeholder: '발급 기관을 입력해주세요.', max: 160 },
    { name: 'obtainedAt', label: '취득 연월', required: true, inputType: 'month' },
    { name: 'credentialUrl', label: '자격 확인 링크', inputType: 'url', placeholder: 'https://', hint: '공개 가능한 확인 페이지가 있다면 입력해주세요.', max: 2048 }
  ],
  experience: [
    { name: 'company', label: '회사명', required: true, placeholder: '회사명을 입력해주세요.', max: 160 },
    { name: 'position', label: '직책 · 직무', required: true, placeholder: '예: 모바일 앱 개발자', max: 160 },
    { name: 'startDate', label: '입사 연월', required: true, inputType: 'month' },
    { name: 'endDate', label: '퇴사 연월', required: true, inputType: 'month' },
    { name: 'description', label: '주요 업무와 경험', required: true, multiline: true, placeholder: '담당 업무와 주요 경험을 적어주세요.', max: 6000 }
  ]
};

function createField(def, data) {
  const container = textElement('div', '', 'field'); container.dataset.container = def.name;
  const label = textElement('label', def.label); label.htmlFor = `field-${def.name}`;
  if (def.required) label.append(textElement('span', '필수', 'required-label'));
  const input = document.createElement(def.multiline ? 'textarea' : 'input'); input.id = `field-${def.name}`; input.name = def.name; input.dataset.field = def.name;
  if (!def.multiline) input.type = def.inputType || 'text'; else input.rows = def.name === 'impact' || def.name === 'description' ? 5 : 3;
  input.required = !!def.required; if (def.max) input.maxLength = def.max; if (def.placeholder) input.placeholder = def.placeholder;
  const value = data[def.name]; input.value = Array.isArray(value) ? value.join(', ') : typeof value === 'string' ? value : '';
  input.setAttribute('aria-describedby', `${def.hint ? `hint-${def.name} ` : ''}error-${def.name}`);
  const error = textElement('p', '', 'error'); error.id = `error-${def.name}`; error.hidden = true;
  container.append(label, input);
  if (def.hint) { const hint = textElement('p', def.hint, 'field-hint'); hint.id = `hint-${def.name}`; container.append(hint); }
  container.append(error); return container;
}
function renderFields(data = {}) {
  const fields = $('#fields'); fields.replaceChildren(); let dates;
  for (const def of fieldDefinitions[state.type]) {
    if (state.type === 'experience' && def.name === 'startDate') { dates = textElement('div', '', 'date-row'); fields.append(dates); }
    if (state.type === 'experience' && ['startDate', 'endDate'].includes(def.name)) dates.append(createField(def, data));
    else fields.append(createField(def, data));
    if (state.type === 'experience' && def.name === 'endDate') {
      const wrapper = textElement('div', '', 'field current-field'); const label = textElement('label', '', 'check-label'); label.htmlFor = 'field-current';
      const input = document.createElement('input'); input.type = 'checkbox'; input.id = 'field-current'; input.name = 'current'; input.dataset.field = 'current'; input.checked = data.current === true;
      label.append(input, textElement('span', '현재 재직 중')); wrapper.append(label); fields.append(wrapper);
    }
  }
  updateCurrent();
}
function updateCurrent() {
  if (state.type !== 'experience') return;
  const current = $('#field-current').checked; const field = $('#field-endDate');
  $('[data-container="endDate"]').hidden = current; field.required = !current; field.disabled = current;
  if (current) { field.removeAttribute('aria-invalid'); $('#error-endDate').hidden = true; }
}
function readData() {
  const data = {};
  for (const def of fieldDefinitions[state.type]) data[def.name] = $(`#field-${def.name}`).value.trim();
  if (state.type === 'project') data.stack = [...new Set(data.stack.split(',').map(value => value.trim()).filter(Boolean))];
  if (state.type === 'experience') { data.current = $('#field-current').checked; if (data.current) data.endDate = ''; }
  return data;
}
function snapshot() { return JSON.stringify({ data: readData(), published: $('#published').checked }); }
function updateDirty() {
  if (!state.editorOpen) return;
  state.dirty = snapshot() !== state.baseline;
  $('#edit-state').textContent = state.dirty ? '저장하지 않은 변경' : state.selected ? '저장된 내용' : '새 항목';
  $('#edit-state').classList.toggle('dirty', state.dirty);
}
function renderPreview() {
  const data = readData(); const published = $('#published').checked; const preview = $('#preview');
  preview.replaceChildren(); const grid = document.createElement('dl'); grid.className = `preview-grid${state.type === 'project' ? '' : ' simple'}`;
  const entries = state.type === 'project'
    ? [['프로젝트명', data.title], ['주요 역할', data.role], ['개발 기간', data.period], ['주요 개발 스킬', data.stack.join(' · ')], ['성과 및 기대효과', data.impact]]
    : state.type === 'certification' ? [['자격증명', data.name], ['발급 기관', data.issuer], ['취득 연월', data.obtainedAt], ['자격 확인 링크', data.credentialUrl || '링크 없음']]
    : [['회사명', data.company], ['직책 · 직무', data.position], ['재직 기간', `${data.startDate || '입사 연월'} ~ ${data.current ? '현재' : data.endDate || '퇴사 연월'}`], ['주요 업무와 경험', data.description]];
  for (const [label, value] of entries) { const cell = textElement('div', '', 'preview-cell'); cell.append(textElement('dt', label), textElement('dd', value || '입력한 내용이 표시됩니다.')); grid.append(cell); }
  preview.append(grid); $('#preview-state').textContent = published ? '저장 시 공개' : '비공개 초안';
  $('#publish-note').textContent = published ? '저장한 내용이 사이트에 공개됩니다.' : '선택하지 않으면 비공개 초안으로 저장됩니다.';
}
function openEditor(item = null, focus = false) {
  state.selected = item; state.editorOpen = true; state.dirty = false; renderFields(item?.data || {});
  $('#published').checked = item?.published === true; $('#editor-eyebrow').textContent = item ? 'EDIT RECORD' : 'NEW RECORD';
  $('#editor-title').textContent = `${item ? '' : '새 '}${labels[state.type]}${item ? ' 수정' : ''}`;
  $('#delete-item').hidden = !item; $('#editor-empty').hidden = true; $('#editor-panel').hidden = false; $('#preview-panel').hidden = false;
  state.baseline = snapshot(); updateDirty(); renderPreview(); renderList(); formError();
  if (focus) { $('#editor-panel').scrollIntoView({ behavior: 'smooth', block: 'start' }); $('#fields input, #fields textarea')?.focus({ preventScroll: true }); }
}
function closeEditor() { state.selected = null; state.editorOpen = false; state.dirty = false; state.baseline = ''; $('#editor-empty').hidden = false; $('#editor-panel').hidden = true; $('#preview-panel').hidden = true; }
function itemTitle(item) { return item.data?.title || item.data?.name || item.data?.company || '이름 없는 항목'; }
function renderList() {
  const list = $('#item-list'); list.replaceChildren(); $('#item-count').textContent = `${state.items.length}개`; $('#list-title').textContent = labels[state.type];
  $('#list-empty').hidden = state.items.length > 0 || !$('#list-loading').hidden;
  for (const item of state.items) {
    const button = textElement('button', '', 'record-button'); button.type = 'button'; button.disabled = state.busy || state.loading;
    button.setAttribute('aria-current', state.selected?.id === item.id ? 'true' : 'false');
    const top = textElement('span', '', 'record-top'); top.append(textElement('span', itemTitle(item), 'record-title'), textElement('span', item.published ? '공개' : '비공개', `badge${item.published ? ' published' : ''}`));
    const date = item.updatedAt ? new Date(item.updatedAt) : null; const dateText = date && !Number.isNaN(date.valueOf()) ? date.toLocaleDateString('ko-KR') : '';
    button.append(top, textElement('span', dateText ? `${dateText} 수정` : '저장된 항목', 'record-meta'));
    button.addEventListener('click', () => { if (state.selected?.id === item.id) return; if (canLeave()) { notice(); openEditor(item, true); } }); list.append(button);
  }
}
async function loadItems({ preserve = false } = {}) {
  const requestId = ++state.loadId; const type = state.type; state.loading = true; syncDisabled(); $('#list-loading').hidden = false; $('#list-empty').hidden = true;
  try {
    const payload = await request(`admin/items?type=${encodeURIComponent(type)}`);
    if (requestId !== state.loadId || !state.authenticated) return;
    if (!Array.isArray(payload.items)) throw new RequestError('목록을 불러오지 못했어요. 잠시 후 다시 시도해주세요.', 0);
    state.items = payload.items;
    if (!preserve) { const existing = state.items.find(item => item.id === state.selected?.id); if (existing) openEditor(existing); else closeEditor(); }
    renderList();
  } catch (error) { if (requestId === state.loadId) handleFailure(error); }
  finally { if (requestId === state.loadId) { state.loading = false; $('#list-loading').hidden = true; renderList(); syncDisabled(); } }
}
function validate() {
  let firstInvalid; const data = readData();
  for (const def of fieldDefinitions[state.type]) {
    const input = $(`#field-${def.name}`); const error = $(`#error-${def.name}`); let message = '';
    const skip = state.type === 'experience' && def.name === 'endDate' && data.current;
    const value = input.value.trim();
    if (!skip && def.required && (!value || (def.name === 'stack' && !data.stack.length))) message = `${def.label}을(를) 입력해주세요.`;
    else if (!skip && def.max && value.length > def.max) message = `${def.label}은(는) ${def.max.toLocaleString('ko-KR')}자 이내로 입력해주세요.`;
    else if (!skip && /[<>]/.test(value)) message = '꺾쇠 기호(<, >)를 빼고 일반 문장으로 입력해주세요.';
    else if (!skip && /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) message = '붙여넣은 내용에 사용할 수 없는 문자가 있어요. 해당 내용을 직접 입력해주세요.';
    else if (def.name === 'stack' && data.stack.length > def.maxItems) message = `주요 개발 스킬은 최대 ${def.maxItems}개까지 입력할 수 있어요.`;
    else if (def.name === 'stack' && data.stack.some(skill => skill.length > def.itemMax)) message = `스킬 하나당 ${def.itemMax}자 이내로 입력해주세요.`;
    else if (!skip && def.inputType === 'month' && value && (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value) || value.startsWith('0000'))) message = '연도와 월을 올바르게 입력해주세요.';
    else if (def.name === 'credentialUrl' && value) { try { const url = new URL(value); if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) throw new Error(); } catch { message = 'https://로 시작하는 공개 페이지 주소를 입력해주세요.'; } }
    if (!skip && state.type === 'experience' && def.name === 'endDate' && data.startDate && value && value < data.startDate) message = '퇴사 연월은 입사 연월 이후로 입력해주세요.';
    error.textContent = message; error.hidden = !message; if (message) { input.setAttribute('aria-invalid', 'true'); firstInvalid ||= input; } else input.removeAttribute('aria-invalid');
  }
  if (firstInvalid) { formError('입력 내용을 확인해주세요. 표시된 항목을 수정하면 저장할 수 있어요.'); firstInvalid.focus(); return false; }
  return true;
}

$('#login-form').addEventListener('submit', async event => {
  event.preventDefault(); const password = $('#password').value; $('#login-error').hidden = true; $('#password').removeAttribute('aria-invalid');
  if (!password) { $('#login-error').textContent = '비밀번호를 입력해주세요.'; $('#login-error').hidden = false; $('#password').setAttribute('aria-invalid', 'true'); $('#password').focus(); return; }
  $('#login-button').disabled = true; $('#login-button').textContent = '로그인 중…';
  try { await request('admin/login', { method: 'POST', body: JSON.stringify({ password }) }); showWorkspace(); notice(state.dirty ? '작성 중이던 내용을 이어서 편집할 수 있어요.' : '로그인했어요. 관리할 항목을 선택해주세요.'); await loadItems({ preserve: state.editorOpen }); }
  catch (error) { $('#login-error').textContent = error.status === 401 ? '비밀번호를 다시 확인해주세요.' : error.message; $('#login-error').hidden = false; $('#password').setAttribute('aria-invalid', 'true'); }
  finally { $('#login-button').disabled = false; $('#login-button').textContent = '로그인'; $('#password').value = ''; }
});
$('#logout').addEventListener('click', async () => { if (state.busy || !canLeave()) return; $('#logout').disabled = true; try { await request('admin/logout', { method: 'POST', body: '{}' }); state.loadId++; state.items = []; closeEditor(); showLogin(); $('#password').focus(); } catch (error) { handleFailure(error); } finally { $('#logout').disabled = false; } });
for (const tab of document.querySelectorAll('[data-type]')) {
  tab.addEventListener('click', async () => { if (state.busy || tab.dataset.type === state.type || !canLeave()) return; state.type = tab.dataset.type; state.items = []; closeEditor(); notice();
    for (const button of document.querySelectorAll('[data-type]')) { const active = button === tab; button.setAttribute('aria-selected', String(active)); button.tabIndex = active ? 0 : -1; }
    $('#content-panel').setAttribute('aria-labelledby', tab.id); renderList(); await loadItems();
  });
  tab.addEventListener('keydown', event => { const tabs = [...document.querySelectorAll('[data-type]')]; const index = tabs.indexOf(tab); let next;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length; else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length; else if (event.key === 'Home') next = 0; else if (event.key === 'End') next = tabs.length - 1;
    if (next !== undefined) { event.preventDefault(); tabs[next].focus(); tabs[next].click(); }
  });
}
$('#new-item').addEventListener('click', () => { if (!state.busy && canLeave()) { notice(); openEditor(null, true); } });
$('#reload-list').addEventListener('click', async () => { if (state.busy || !canLeave()) return; notice(); await loadItems(); });
$('#reset-item').addEventListener('click', () => { if (state.busy || !canLeave()) return; openEditor(state.selected); notice('저장 전 변경 내용을 취소했어요.'); });
$('#editor-form').addEventListener('input', () => { updateCurrent(); updateDirty(); renderPreview(); });
$('#editor-form').addEventListener('change', () => { updateCurrent(); updateDirty(); renderPreview(); });
$('#editor-form').addEventListener('submit', async event => {
  event.preventDefault(); if (state.busy || !state.authenticated) return; formError(); notice(); if (!validate()) return;
  const selected = state.selected; const data = readData(); const published = $('#published').checked;
  const body = { type: state.type, data, published, ...(selected ? { version: selected.version } : {}) }; setBusy(true);
  try {
    const payload = await request(selected ? `admin/items/${encodeURIComponent(selected.id)}` : 'admin/items', { method: selected ? 'PUT' : 'POST', body: JSON.stringify(body) });
    if (!payload.item?.id) throw new RequestError('저장 결과를 확인할 수 없어요. 입력 내용을 복사한 뒤 목록을 새로고침해 저장 여부를 확인해주세요.', 0);
    const index = state.items.findIndex(item => item.id === payload.item.id); if (index >= 0) state.items[index] = payload.item; else state.items.unshift(payload.item);
    openEditor(payload.item); notice(published ? '저장했어요. 사이트에 공개된 내용을 확인할 수 있어요.' : '비공개 초안으로 저장했어요. 사이트에는 표시되지 않아요.');
    channel?.postMessage({ type: 'content-updated' });
  } catch (error) { handleFailure(error, 'form'); }
  finally { setBusy(false); updateCurrent(); }
});
$('#delete-item').addEventListener('click', async () => {
  if (state.busy || !state.selected) return;
  if (!window.confirm(`“${itemTitle(state.selected)}” 항목을 삭제할까요? 사이트에서도 표시되지 않습니다.${state.dirty ? '\n저장하지 않은 변경 내용도 사라집니다.' : ''}`)) return;
  const selected = state.selected; setBusy(true); $('#save-item').textContent = '처리 중…'; formError();
  try { await request(`admin/items/${encodeURIComponent(selected.id)}`, { method: 'DELETE', body: JSON.stringify({ version: selected.version }) }); state.items = state.items.filter(item => item.id !== selected.id); closeEditor(); renderList(); notice('삭제했어요. 사이트에서도 더 이상 표시되지 않아요.'); channel?.postMessage({ type: 'content-updated' }); }
  catch (error) { handleFailure(error, 'form'); } finally { setBusy(false); if (state.editorOpen) updateCurrent(); }
});
for (const link of document.querySelectorAll('[data-leave]')) link.addEventListener('click', event => { if (!canLeave()) event.preventDefault(); });
window.addEventListener('beforeunload', event => { if (state.dirty) { event.preventDefault(); event.returnValue = ''; } });
async function initialize() { try { const session = await request('admin/session'); if (!session.authenticated) { showLogin(); return; } showWorkspace(); await loadItems(); } catch (error) { showLogin(error.status === 401 ? '' : error.message); } }
initialize();
