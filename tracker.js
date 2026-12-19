'use strict';

const DEFAULT = { target: 7715, rate: 196, entries: [] };
const STORE = 'ya-ya-score-tracker-v1';
const CLOUD = 'ya-ya-score-cloud-v1';
const SESSION = 'ya-ya-score-auth-session-v1';
const ROW_ID = 'ya-ya-score-tracker';
const DEFAULT_CLOUD = Object.freeze({
  url: 'https://hjcajqmxxvfdkpvwlvmx.supabase.co',
  key: 'sb_publishable_plZ3f3MPFmdTaRTAXBA-8Q_ZyogM7S7',
  adminUid: '8ed9d52d-0fde-4772-b24b-fc3a01bc48dc'
});
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const $ = id => document.getElementById(id);
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const validData = value => value &&
  Number.isSafeInteger(value.target) && value.target > 0 &&
  Number.isSafeInteger(value.rate) && value.rate > 0 &&
  Array.isArray(value.entries) &&
  value.entries.every(entry => typeof entry.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(entry.date) &&
    Number.isSafeInteger(entry.score) && entry.score >= 0);

function readJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function getConfig() {
  const config = readJSON(CLOUD, null);
  if (config && typeof config.url === 'string' && typeof config.key === 'string' &&
      UUID_RE.test(config.adminUid || '')) return config;
  return DEFAULT_CLOUD;
}

let data = (() => {
  const cached = readJSON(STORE, null);
  return validData(cached) ? cached : structuredClone(DEFAULT);
})();
let session = null;
let isAdmin = false;
let rowExists = false;
let editingDate = null;
let lastSyncedState = null;
let refreshInProgress = false;

$('date').value = today();

function fmt(value) {
  return Math.round(value).toLocaleString('zh-CN');
}

function setMessage(text, type = '') {
  const element = $('message');
  element.textContent = text;
  element.className = 'note' + (type ? ` ${type}` : '');
}

function setCloudMessage(text, type = '') {
  const element = $('cloudMessage');
  element.textContent = text;
  element.className = 'note' + (type ? ` ${type}` : '');
}

function render() {
  const done = data.entries.reduce((sum, entry) => sum + entry.score, 0);
  const remain = Math.max(0, data.target - done);
  const percent = Math.min(100, done / data.target * 100);
  $('targetView').textContent = fmt(data.target);
  $('doneView').textContent = fmt(done);
  $('remainView').textContent = fmt(remain);
  $('percent').textContent = `${percent.toFixed(1)}%`;
  $('bar').style.width = `${percent}%`;
  document.querySelector('[role=progressbar]').setAttribute('aria-valuenow', percent.toFixed(1));
  $('progressNote').textContent = remain === 0
    ? '🎉 目标达成！大耳狗为你撒花！'
    : `已经走完 ${percent.toFixed(1)}%，继续稳稳向前吧！`;
  $('rateView').textContent = fmt(data.rate);
  const days = remain === 0 ? 0 : Math.ceil(remain / data.rate);
  $('daysView').textContent = `${days} 天`;
  const finish = new Date();
  finish.setDate(finish.getDate() + days);
  $('finishView').textContent = remain === 0
    ? '已完成'
    : `${finish.getMonth() + 1}月${finish.getDate()}日`;
  $('targetInput').value = data.target;
  $('rateInput').value = data.rate;
  $('date').value = $('date').value || today();

  $('adminControls').hidden = !isAdmin;
  $('adminSession').hidden = !session;
  $('loginPanel').hidden = Boolean(session);
  $('cloudConfigCard').hidden = !isAdmin;
  $('initCloud').hidden = !isAdmin || rowExists;
  $('clearBtn').hidden = !isAdmin || data.entries.length === 0;
  for (const formId of ['settingsForm', 'entryForm']) {
    $(formId).querySelectorAll('input, button').forEach(control => {
      control.disabled = !isAdmin || !rowExists;
    });
  }
  $('adminIdentity').textContent = session?.user?.email || '管理员已登录';
  $('authStatus').textContent = !session
    ? '访客模式：仅可查看公开进度。'
    : isAdmin
      ? '管理员已登录：可以管理目标和每日记录。'
      : '此账号不是指定管理员；当前仍为只读访客。';
  $('authStatus').className = 'note' + (isAdmin ? ' success' : '');

  const sorted = [...data.entries].sort((a, b) => b.date.localeCompare(a.date));
  $('history').replaceChildren();
  if (!sorted.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = '还没有公开记录，今天就来写下第一笔吧 ☁️';
    $('history').append(empty);
    return;
  }
  sorted.forEach(entry => {
    const row = document.createElement('div');
    row.className = 'entry';
    const info = document.createElement('div');
    const date = document.createElement('div');
    date.textContent = entry.date;
    const subtitle = document.createElement('div');
    subtitle.className = 'entry-date';
    subtitle.textContent = '今天也有认真努力 ♡';
    info.append(date, subtitle);
    const actions = document.createElement('div');
    actions.className = 'entry-actions';
    const score = document.createElement('span');
    score.className = 'entry-score';
    score.textContent = `+${fmt(entry.score)} 分`;
    actions.append(score);
    if (isAdmin) {
      const edit = document.createElement('button');
      edit.className = 'secondary';
      edit.type = 'button';
      edit.textContent = '修改';
      edit.setAttribute('aria-label', `修改 ${entry.date} 记录`);
      edit.addEventListener('click', () => startEdit(entry));
      const remove = document.createElement('button');
      remove.className = 'danger';
      remove.type = 'button';
      remove.textContent = '删除';
      remove.setAttribute('aria-label', `删除 ${entry.date} 记录`);
      remove.addEventListener('click', () => deleteEntry(entry.date));
      actions.append(edit, remove);
    }
    row.append(info, actions);
    $('history').append(row);
  });
}

function saveLocal() {
  localStorage.setItem(STORE, JSON.stringify(data));
  render();
}

function setSession(value) {
  session = value;
  if (value) localStorage.setItem(SESSION, JSON.stringify(value));
  else localStorage.removeItem(SESSION);
  isAdmin = Boolean(value?.user?.id && value.user.id.toLowerCase() === getConfig()?.adminUid.toLowerCase());
  render();
}

async function authRequest(path, { method = 'GET', body, token } = {}) {
  const config = getConfig();
  if (!config) throw new Error('请先设置 Supabase 公开连接。');
  let response;
  try {
    response = await fetch(`${config.url}/auth/v1/${path}`, {
      method,
      headers: {
        apikey: config.key,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
  } catch {
    throw new Error('无法连接 Supabase，请检查网络和项目 URL。');
  }
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(payload?.msg || payload?.message || payload?.error_description ||
      `Supabase Auth 返回 ${response.status}`);
  }
  return payload;
}

function storeAuthPayload(payload) {
  const config = getConfig();
  setSession({
    access_token: payload.access_token,
    refresh_token: payload.refresh_token,
    expires_at: Date.now() + Number(payload.expires_in || 3600) * 1000,
    user: payload.user,
    project_url: config.url
  });
}

async function refreshSession() {
  if (!session?.refresh_token) return null;
  try {
    const payload = await authRequest('token?grant_type=refresh_token', {
      method: 'POST',
      body: { refresh_token: session.refresh_token }
    });
    storeAuthPayload(payload);
    return session;
  } catch (error) {
    setSession(null);
    setMessage(`登录状态已失效，请重新登录：${error.message}`, 'error');
    return null;
  }
}

async function activeToken() {
  if (!session) return null;
  if (session.project_url !== getConfig()?.url) {
    setSession(null);
    return null;
  }
  if (session.expires_at <= Date.now() + 60_000) {
    await refreshSession();
  }
  return session?.access_token || null;
}

async function restRequest(method, body) {
  const config = getConfig();
  if (!config) throw new Error('请先设置 Supabase 公开连接。');
  const token = await activeToken();
  let response;
  try {
    response = await fetch(
      `${config.url}/rest/v1/tracker_state?id=eq.${encodeURIComponent(ROW_ID)}&select=id,target,rate,entries`,
      {
        method,
        headers: {
          apikey: config.key,
          ...(token
            ? { Authorization: `Bearer ${token}` }
            : config.key.startsWith('eyJ')
              ? { Authorization: `Bearer ${config.key}` }
              : {}),
          'Content-Type': 'application/json',
          ...(method !== 'GET' ? { Prefer: 'return=representation' } : {})
        },
        ...(body ? { body: JSON.stringify(body) } : {})
      }
    );
  } catch {
    throw new Error('无法连接 Supabase，请检查网络和项目 URL。');
  }
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(payload?.message || payload?.hint || `Supabase REST 返回 ${response.status}`);
  }
  return payload;
}

function acceptRemoteRow(row) {
  const remote = { target: row.target, rate: row.rate, entries: row.entries };
  if (!validData(remote)) throw new Error('云端记录格式不正确，未覆盖本机数据。');
  data = remote;
  rowExists = true;
  lastSyncedState = JSON.stringify(data);
  localStorage.setItem(STORE, JSON.stringify(data));
  render();
}

async function loadCloud() {
  const rows = await restRequest('GET');
  if (!Array.isArray(rows)) throw new Error('Supabase 返回了无法识别的记录格式。');
  if (!rows.length) {
    rowExists = false;
    lastSyncedState = null;
    render();
    setCloudMessage(isAdmin
      ? '云端尚无记录；请登录管理员后选择显式初始化。'
      : '云端尚未初始化，访客暂时没有公开记录。');
    return;
  }
  acceptRemoteRow(rows[0]);
  setCloudMessage('公开进度已从云端载入。', 'success');
}

async function saveCloud() {
  if (!isAdmin || !session) throw new Error('只有指定管理员可以保存。');
  if (!rowExists) throw new Error('云端记录尚未初始化，请先使用初始化按钮。');
  const rows = await restRequest('PATCH', {
    target: data.target,
    rate: data.rate,
    entries: data.entries,
    updated_at: new Date().toISOString()
  });
  if (!Array.isArray(rows) || rows.length !== 1) {
    throw new Error('云端没有确认更新任何记录；请检查管理员 UID 和 RLS 策略。');
  }
  lastSyncedState = JSON.stringify(data);
  setCloudMessage('更改已保存并公开同步。', 'success');
}

async function initializeCloud() {
  if (!isAdmin) throw new Error('只有指定管理员可以初始化云端记录。');
  const rows = await restRequest('POST', {
    id: ROW_ID,
    target: data.target,
    rate: data.rate,
    entries: data.entries
  });
  if (!Array.isArray(rows) || rows.length !== 1) {
    throw new Error('云端未确认初始化。若记录已存在，请刷新读取，初始化不会覆盖已有记录。');
  }
  acceptRemoteRow(rows[0]);
  setCloudMessage('云端记录已初始化，现有目标与日记已同步。', 'success');
}

function startEdit(entry) {
  editingDate = entry.date;
  $('date').value = entry.date;
  $('score').value = entry.score;
  $('entryHeading').textContent = '✏️ 修改这一天的记录';
  $('addBtn').textContent = '保存修改 ✨';
  $('cancelEdit').hidden = false;
  setMessage('修改日期或分数后保存即可。');
}

function clearEdit() {
  editingDate = null;
  $('date').value = today();
  $('score').value = '';
  $('entryHeading').textContent = '🎀 记录今天的分数';
  $('addBtn').textContent = '收下今天的努力 ✨';
  $('cancelEdit').hidden = true;
}

async function saveChange(successMessage) {
  saveLocal();
  try {
    await saveCloud();
    setMessage(successMessage, 'success');
  } catch (error) {
    setMessage(`本机已暂存，但云端保存失败：${error.message}`, 'error');
  }
}

async function deleteEntry(date) {
  if (!isAdmin || !confirm(`确定删除 ${date} 的记录吗？`)) return;
  data.entries = data.entries.filter(entry => entry.date !== date);
  if (editingDate === date) clearEdit();
  await saveChange('记录已删除。');
}

$('configForm').addEventListener('submit', async event => {
  event.preventDefault();
  const url = $('supabaseUrl').value.trim().replace(/\/+$/, '');
  const key = $('supabaseKey').value.trim();
  const adminUid = $('adminUid').value.trim();
  if (!/^https:\/\/[a-z0-9.-]+\.supabase\.co$/i.test(url) || !key || !UUID_RE.test(adminUid)) {
    setCloudMessage('请填写有效的 Supabase URL、公开 anon/publishable key 和管理员 UUID。', 'error');
    return;
  }
  const oldConfig = getConfig();
  const config = { url, key, adminUid };
  localStorage.setItem(CLOUD, JSON.stringify(config));
  if (oldConfig && (oldConfig.url !== url || oldConfig.adminUid.toLowerCase() !== adminUid.toLowerCase())) {
    setSession(null);
  }
  $('configDetails').open = false;
  setCloudMessage('正在读取公开进度…');
  try {
    await loadCloud();
  } catch (error) {
    setCloudMessage(`连接失败：${error.message}`, 'error');
  }
});

$('loginForm').addEventListener('submit', async event => {
  event.preventDefault();
  const config = getConfig();
  if (!config) {
    setMessage('请先设置 Supabase 公开连接。', 'error');
    $('configDetails').open = true;
    return;
  }
  const button = $('loginForm').querySelector('button[type=submit]');
  button.disabled = true;
  try {
    const payload = await authRequest('token?grant_type=password', {
      method: 'POST',
      body: { email: $('loginEmail').value.trim(), password: $('loginPassword').value }
    });
    storeAuthPayload(payload);
    $('loginPassword').value = '';
    if (!isAdmin) {
      setMessage('此账号不是数据库中指定的管理员。', 'error');
      return;
    }
    await loadCloud();
    setMessage('管理员登录成功。', 'success');
  } catch (error) {
    setMessage(`登录失败：${error.message}`, 'error');
  } finally {
    button.disabled = false;
  }
});

$('logoutBtn').addEventListener('click', async () => {
  const token = session?.access_token;
  let errorMessage = '';
  if (token) {
    try {
      await authRequest('logout', { method: 'POST', token });
    } catch (error) {
      errorMessage = `服务端退出确认失败：${error.message}。`;
    }
  }
  setSession(null);
  setMessage(errorMessage ? `${errorMessage}本机登录状态已清除。` : '已退出管理员账号。',
    errorMessage ? 'error' : 'success');
});

$('initCloud').addEventListener('click', async () => {
  if (!confirm('仅当云端没有 tracker 记录时才会新增；不会覆盖已有云端数据。继续吗？')) return;
  $('initCloud').disabled = true;
  try {
    await initializeCloud();
  } catch (error) {
    setCloudMessage(`初始化失败：${error.message}`, 'error');
  } finally {
    $('initCloud').disabled = false;
  }
});

$('settingsForm').addEventListener('submit', async event => {
  event.preventDefault();
  const target = Number($('targetInput').value);
  const rate = Number($('rateInput').value);
  if (!Number.isSafeInteger(target) || target < 1 ||
      !Number.isSafeInteger(rate) || rate < 1) {
    setMessage('目标总分和每日保底分数都必须是大于 0 的整数。', 'error');
    return;
  }
  data.target = target;
  data.rate = rate;
  await saveChange('目标设置已保存 ☁️');
});

$('entryForm').addEventListener('submit', async event => {
  event.preventDefault();
  const date = $('date').value;
  const rawScore = $('score').value;
  const score = Number(rawScore);
  if (!date || rawScore.trim() === '' || !Number.isSafeInteger(score) || score < 0) {
    setMessage('请填写日期，并输入大于或等于 0 的整数分数哦。', 'error');
    return;
  }
  const existing = data.entries.find(entry => entry.date === date);
  if (editingDate && editingDate !== date && existing &&
      !confirm(`${date} 已有一条记录，确定用新分数替换吗？`)) return;
  if (!editingDate && existing &&
      !confirm(`${date} 已经有一条记录（${existing.score} 分），要用新分数替换吗？`)) return;
  data.entries = data.entries.filter(entry => entry.date !== editingDate && entry.date !== date);
  data.entries.push({ date, score });
  clearEdit();
  await saveChange('记录成功！今天的努力已经收进小屋啦 ☁️');
});

$('cancelEdit').addEventListener('click', clearEdit);
$('clearBtn').addEventListener('click', async () => {
  if (!isAdmin || !confirm('确定清空所有努力日记吗？此操作无法撤销。')) return;
  data.entries = [];
  clearEdit();
  await saveChange('记录已清空。');
});

async function verifySavedSession() {
  const stored = readJSON(SESSION, null);
  if (!stored || stored.project_url !== getConfig()?.url) return;
  session = stored;
  if (session.expires_at <= Date.now() + 60_000) {
    await refreshSession();
  }
  if (!session) return;
  try {
    const user = await authRequest('user', { token: session.access_token });
    session.user = user;
    setSession(session);
  } catch {
    setSession(null);
  }
}

async function refreshPublicData() {
  if (refreshInProgress || !getConfig() || document.hidden) return;
  if (lastSyncedState !== null && JSON.stringify(data) !== lastSyncedState) return;
  refreshInProgress = true;
  try {
    await loadCloud();
  } catch (error) {
    setCloudMessage(`读取公开进度失败：${error.message}`, 'error');
  } finally {
    refreshInProgress = false;
  }
}

render();
const initialConfig = getConfig();
if (initialConfig) {
  $('supabaseUrl').value = initialConfig.url;
  $('supabaseKey').value = initialConfig.key;
  $('adminUid').value = initialConfig.adminUid;
  verifySavedSession()
    .then(() => loadCloud())
    .catch(error => setCloudMessage(`读取公开进度失败：${error.message}`, 'error'));
} else {
  $('configDetails').open = true;
}
window.addEventListener('focus', refreshPublicData);
window.setInterval(refreshPublicData, 30_000);
