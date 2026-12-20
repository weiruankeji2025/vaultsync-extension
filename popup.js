'use strict';
const $ = (id) => document.getElementById(id);
const msg = (t) => { $('msg').textContent = t; };
let entries = [];

async function loadEnvelope() {
  const d = await chrome.storage.local.get('envelope');
  return d.envelope || null;
}
async function unlock() {
  const pw = $('master').value;
  const env = await loadEnvelope();
  if (!env) return msg('本地还没有保险库：先拉取或导入 / No vault yet: pull or import first');
  try {
    const vault = await VaultCrypto.decryptVault(pw, env);
    if (!vault || !Array.isArray(vault.entries)) throw new Error('bad');
    entries = vault.entries.filter((e) => !e.deleted);
    await chrome.storage.session.set({ unlockedAt: Date.now(), entries });
    $('unlock-view').classList.add('hidden');
    $('vault-view').classList.remove('hidden');
    $('master').value = '';
    render();
  } catch { msg('解锁失败：主密码错误或数据损坏 / Unlock failed'); }
}
function hostOf(url) { try { return new URL(url).hostname; } catch { return ''; } }
async function render() {
  const q = $('search').value.trim().toLowerCase();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const host = tab && tab.url ? hostOf(tab.url) : '';
  const list = $('list');
  list.replaceChildren();
  const match = (u) => { const h = hostOf(u); return h && host && (host === h || host.endsWith('.' + h)); };
  const sorted = [...entries].sort((a, b) => match(b.url) - match(a.url));
  for (const e of sorted) {
    if (q && ![e.name, e.username, e.url].join(' ').toLowerCase().includes(q)) continue;
    const div = document.createElement('div'); div.className = 'entry';
    const b = document.createElement('b'); b.textContent = e.name || '(未命名)';
    const small = document.createElement('small');
    small.textContent = [e.username, hostOf(e.url)].filter(Boolean).join(' · ') + (match(e.url) ? ' ✓ 本站' : '');
    const fill = document.createElement('button'); fill.textContent = '自动填写';
    fill.onclick = () => autofill(e);
    const copy = document.createElement('button'); copy.className = 'ghost'; copy.textContent = '复制密码';
    copy.onclick = async () => { await navigator.clipboard.writeText(e.password || ''); msg('已复制 / Copied'); };
    div.append(b, small, fill, copy);
    list.appendChild(div);
  }
  if (!list.children.length) list.textContent = '暂无匹配条目 / No matching entries';
}
async function autofill(entry) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) return msg('找不到当前标签页 / No active tab');
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (username, password) => {
        const setVal = (el, v) => {
          const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        };
        const pw = document.querySelector('input[type="password"]');
        if (!pw) return 'no-password-field';
        const form = pw.form || document;
        const user = form.querySelector('input[type="email"],input[name*="user" i],input[name*="email" i],input[name*="account" i],input[type="text"]');
        if (user && username) setVal(user, username);
        setVal(pw, password);
        pw.focus();
        return 'filled';
      },
      args: [entry.username || '', entry.password || ''],
    });
    msg(res && res.result === 'filled' ? '已填写，请确认后登录 / Filled' : '页面上没找到密码框 / No password field found');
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
    const file = gist.files['vaultsync.json'];
    if (!file) throw new Error('Gist 里没有 vaultsync.json');
    let env;
    if (file.truncated && file.raw_url) {
      const raw = await fetch(file.raw_url, { headers: { Authorization: 'Bearer ' + token } });
      env = await raw.json();
    } else env = JSON.parse(file.content);
    if (!VaultCrypto.validateEnvelope(env)) throw new Error('远端数据不是有效的保险库');
    await chrome.storage.local.set({ envelope: env, gistId: id });
    await chrome.storage.session.set({ gistToken: token });
    msg('拉取完成，输入主密码解锁 / Pulled — unlock now');
  } catch (e) { msg('拉取失败：' + e.message); }
}
$('btn-unlock').onclick = unlock;
$('master').addEventListener('keydown', (e) => { if (e.key === 'Enter') unlock(); });
$('btn-pull').onclick = pull;
$('search').oninput = render;
$('btn-lock').onclick = async () => {
  entries = [];
  $('list').replaceChildren();
  await chrome.storage.session.clear();
  $('vault-view').classList.add('hidden');
  $('unlock-view').classList.remove('hidden');
  msg('已锁定 / Locked');
};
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
// 会话内已解锁则直接进入 / restore unlocked session
chrome.storage.session.get('entries').then((d) => {
  if (d.entries && d.entries.length) {
    entries = d.entries;
    $('unlock-view').classList.add('hidden');
    $('vault-view').classList.remove('hidden');
    render();
  }
});
