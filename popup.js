'use strict';
const $ = (id) => document.getElementById(id);
const msg = (t) => { $('msg').textContent = t; };
const SESSION_TIMEOUT_MS = 15 * 60 * 1000; // 15 分钟无操作自动锁定 / auto-lock after 15 min idle
let entries = [];

// --- 纯函数（可单测）/ pure helpers (unit-testable) ---
// 条目网址可能是 "github.com" 裸域名，也可能带 https://；统一取主机名并去掉 www.
function hostOf(url) {
  if (!url) return '';
  const s = String(url).trim();
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : 'https://' + s);
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch { return ''; }
}
// 当前站点是否与条目域名匹配（含子域名，防 evilgithub.com 冒充）
function hostMatches(currentHost, entryUrl) {
  const h = hostOf(entryUrl);
  const cur = String(currentHost || '').toLowerCase().replace(/^www\./, '');
  return !!h && !!cur && (cur === h || cur.endsWith('.' + h));
}
// --- 纯函数结束 / end pure helpers ---

async function loadEnvelope() {
  const d = await chrome.storage.local.get('envelope');
  return d.envelope || null;
}
async function touchSession() {
  await chrome.storage.session.set({ unlockedAt: Date.now(), entries });
}
async function unlock() {
  const pw = $('master').value;
  const env = await loadEnvelope();
  if (!env) return msg('本地还没有保险库：先拉取或导入 / No vault yet: pull or import first');
  try {
    const vault = await VaultCrypto.decryptVault(pw, env);
    if (!vault || !Array.isArray(vault.entries)) throw new Error('bad');
    entries = vault.entries.filter((e) => !e.deleted);
    await touchSession();
    $('unlock-view').classList.add('hidden');
    $('vault-view').classList.remove('hidden');
    $('master').value = '';
    render();
  } catch { msg('解锁失败：主密码错误或数据损坏 / Unlock failed'); }
}
async function currentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}
async function render() {
  const q = $('search').value.trim().toLowerCase();
  const tab = await currentTab();
  const host = tab && tab.url ? hostOf(tab.url) : '';
  const list = $('list');
  list.replaceChildren();
  const sorted = [...entries].sort((a, b) => hostMatches(host, b.url) - hostMatches(host, a.url));
  for (const e of sorted) {
    if (q && ![e.name, e.username, e.url].join(' ').toLowerCase().includes(q)) continue;
    const div = document.createElement('div'); div.className = 'entry';
    const b = document.createElement('b'); b.textContent = e.name || '(未命名)';
    const small = document.createElement('small');
    small.textContent = [e.username, hostOf(e.url)].filter(Boolean).join(' · ') + (hostMatches(host, e.url) ? ' ✓ 本站' : '');
    const fill = document.createElement('button'); fill.textContent = '自动填写';
    fill.onclick = () => autofill(e);
    const copy = document.createElement('button'); copy.className = 'ghost'; copy.textContent = '复制密码';
    copy.onclick = async () => { await navigator.clipboard.writeText(e.password || ''); msg('已复制（剪贴板不会自动清除，用完留意）/ Copied'); };
    div.append(b, small, fill, copy);
    list.appendChild(div);
  }
  if (!list.children.length) list.textContent = '暂无匹配条目 / No matching entries';
}
async function autofill(entry) {
  const tab = await currentTab();
  if (!tab || !tab.id) return msg('找不到当前标签页 / No active tab');
  const host = tab.url ? hostOf(tab.url) : '';
  if (!/^https?:\/\//i.test(tab.url || '')) return msg('当前页面不是普通网页，无法填写 / Not a web page');
  // 域名不匹配必须显式确认，防把密码填进仿冒站 / explicit confirm on host mismatch
  const entryHost = hostOf(entry.url);
  if (entryHost && !hostMatches(host, entry.url)) {
    const ok = confirm('⚠️ 域名不匹配\n条目属于：' + entryHost + '\n当前网站：' + (host || '未知') +
      '\n把密码填到不匹配的网站可能泄露账号。确定要填吗？');
    if (!ok) return msg('已取消填写 / Fill cancelled');
  } else if (!entryHost) {
    const ok = confirm('这个条目没填网址，无法核对当前网站（' + (host || '未知') + '）。确定要填写吗？');
    if (!ok) return msg('已取消填写 / Fill cancelled');
  }
  try {
    // 只注入顶层框架：allFrames 会把密码送进第三方 iframe，故不做。
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (username, password) => {
        const visible = (el) => !el.disabled && !el.readOnly &&
          el.getClientRects().length > 0 &&
          getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none';
        const setVal = (el, v) => {
          const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        };
        const pwFields = [...document.querySelectorAll('input[type="password"]')].filter(visible);
        if (!pwFields.length) return 'no-password-field';
        const pw = pwFields.find((el) => el.autocomplete === 'current-password') ||
          pwFields.find((el) => el.autocomplete !== 'new-password') || pwFields[0];
        const scope = pw.form || document;
        const candidates = [...scope.querySelectorAll('input')].filter((el) =>
          visible(el) && el !== pw &&
          ['text', 'email', 'tel', ''].includes((el.type || '').toLowerCase()));
        const before = candidates.filter((el) =>
          (el.compareDocumentPosition(pw) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
        const pool = before.length ? before : candidates;
        const user = pool.find((el) => ['username', 'email'].includes(el.autocomplete)) ||
          pool.find((el) => /user|email|account|login|phone|mobile/i.test(el.name + ' ' + el.id)) ||
          pool[pool.length - 1];
        if (user && username) setVal(user, username);
        setVal(pw, password);
        pw.focus();
        return 'filled';
      },
      args: [entry.username || '', entry.password || ''],
    });
    if (res && res.result === 'filled') { msg('已填写，请确认后登录 / Filled'); touchSession(); }
    else msg('页面上没找到可见的密码框（登录框在 iframe 里时也会这样）/ No visible password field');
  } catch (e) { msg('填写失败：' + e.message); }
}
async function pull() {
  const id = $('gist-id').value.trim(), token = $('gist-token').value;
  if (!id || !token) return msg('请填 Gist ID 和 Token / Enter Gist ID and token');
  try {
    const res = await fetch('https://api.github.com/gists/' + encodeURIComponent(id), {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) throw new Error('GitHub HTTP ' + res.status);
    const gist = await res.json();
    const file = gist.files && gist.files['vaultsync.json'];
    if (!file) throw new Error('Gist 里没有 vaultsync.json');
    let env;
    if (file.truncated && file.raw_url) {
      // 只把 Token 发给 GitHub 官方 raw 域名 / only send token to GitHub's raw host
      if (hostOf(file.raw_url) !== 'gist.githubusercontent.com') throw new Error('raw 地址域名异常，已中止');
      const raw = await fetch(file.raw_url, { headers: { Authorization: 'Bearer ' + token } });
      if (!raw.ok) throw new Error('raw 拉取 HTTP ' + raw.status);
      env = await raw.json();
    } else env = JSON.parse(file.content);
    if (!VaultCrypto.validateEnvelope(env)) throw new Error('远端数据不是有效的保险库');
    await chrome.storage.local.set({ envelope: env, gistId: id });
    $('gist-token').value = ''; // Token 不存储，用完即弃 / token never stored
    msg('拉取完成，输入主密码解锁 / Pulled — unlock now');
  } catch (e) { msg('拉取失败：' + e.message); }
}
async function lock() {
  entries = [];
  $('list').replaceChildren();
  $('search').value = '';
  await chrome.storage.session.clear();
  $('vault-view').classList.add('hidden');
  $('unlock-view').classList.remove('hidden');
  msg('已锁定 / Locked');
}
$('btn-unlock').onclick = unlock;
$('master').addEventListener('keydown', (e) => { if (e.key === 'Enter') unlock(); });
$('btn-pull').onclick = pull;
$('search').oninput = render;
$('btn-lock').onclick = lock;
$('import-file').onchange = async (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  if (file.size > 5 * 1048576) return msg('文件过大 / File too large');
  try {
    const env = JSON.parse(await file.text());
    if (!VaultCrypto.validateEnvelope(env)) throw new Error('文件格式不对');
    await chrome.storage.local.set({ envelope: env });
    msg('导入完成，输入主密码解锁 / Imported — unlock now');
  } catch (e) { msg('导入失败：' + e.message); }
};
chrome.storage.local.get('gistId').then((d) => { if (d.gistId) $('gist-id').value = d.gistId; });
// 会话内已解锁且未超时才直接进入；超时清掉明文 / restore only within idle timeout
chrome.storage.session.get(['entries', 'unlockedAt']).then(async (d) => {
  if (Array.isArray(d.entries) && d.unlockedAt && Date.now() - d.unlockedAt < SESSION_TIMEOUT_MS) {
    entries = d.entries;
    $('unlock-view').classList.add('hidden');
    $('vault-view').classList.remove('hidden');
    render();
  } else if (d.entries) {
    await chrome.storage.session.clear();
  }
});
