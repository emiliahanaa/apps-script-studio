/* Apps Script Studio – Stage 1
   Sign-in (Google Identity Services), dashboard, real project list, project creation.
   Everything comes from Google's APIs; nothing is simulated. */
(() => {
'use strict';

/* ================= constants ================= */
const APP_VERSION = '0.1.1 (Stage 1)';
const G = 'https://www.googleapis.com/auth/';
const SC = {
  email: G + 'userinfo.email',
  profile: G + 'userinfo.profile',
  projectsRead: G + 'script.projects.readonly',   // list/open projects (read only)
  projectsWrite: G + 'script.projects',           // create projects (asked only when you create one)
  processes: G + 'script.processes',              // recent executions on the dashboard
  driveMeta: G + 'drive.metadata.readonly',       // list script files (names and dates only)
  driveFull: G + 'drive'                          // rename / trash (asked only when you do that)
};
/* Requested at sign-in: read-only access plus your name and email. */
const BASE_SCOPES = [SC.email, SC.profile, SC.projectsRead, SC.processes, SC.driveMeta];
const BASE_SCOPE = BASE_SCOPES.join(' ');
const ALL_SCOPES = Object.values(SC);
/* A broader permission already covers the narrower one. */
const IMPLIED_BY = { [SC.projectsRead]: [SC.projectsWrite], [SC.driveMeta]: [SC.driveFull] };
const SCOPE_WHY = {
  [SC.projectsWrite]: 'Creating a project needs permission to create and edit your Apps Script projects. Google will ask you to approve it.',
  [SC.driveFull]: 'Renaming or trashing a script file needs permission to manage files in your Google Drive. Google will ask you to approve it.'
};
/* Only these three things are saved on this phone. Account and project data stay in memory. */
const K = { client: 'ass.clientId', size: 'ass.textSize', sort: 'ass.sort' };
/* Keys written by earlier versions; deleted at start-up. */
const LEGACY_KEYS = ['ass.hint', 'ass.user', 'ass.recent', 'ass.pinned', 'ass.projects', 'ass.tok'];
const DRIVE = 'https://www.googleapis.com/drive/v3';
const SCRIPT = 'https://script.googleapis.com/v1';

/* ================= tiny helpers ================= */
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } }
};

const ICONS = {
  code: 'M9.4 16.6L4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0l4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z',
  add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  refresh: 'M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
  search: 'M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
  copy: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
  open: 'M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  trash: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  link: 'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z',
  chev: 'M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z'
};
const ico = (n) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;

const dtfFull = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const dtfDay = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
function fmtDate(iso) { const d = new Date(iso); return isNaN(d) ? '—' : dtfFull.format(d); }
function ago(iso) {
  const d = new Date(iso); if (isNaN(d)) return '—';
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60); if (h < 24) return h + ' h ago';
  const dd = Math.round(h / 24); if (dd < 30) return dd + ' d ago';
  return dtfDay.format(d);
}
function fmtDur(s) {
  const n = parseFloat(s); if (isNaN(n)) return '—';
  if (n < 1) return Math.round(n * 1000) + ' ms';
  if (n < 60) return n.toFixed(1) + ' s';
  return Math.floor(n / 60) + ' min ' + Math.round(n % 60) + ' s';
}
const ts = (iso) => Date.parse(iso) || 0;

/* ================= state ================= */
const state = {
  view: 'home',
  user: null,
  projects: [],
  projectsStatus: 'idle',      // idle | loading | ready | error
  projectsError: '',
  query: '',
  sort: ls.get(K.sort, 'modified-desc'),
  processes: null,
  processesError: '',
  processesLoading: false,
  needsSignIn: false,
  missingScopes: [],
  granted: new Set(),
  recent: [],     // recently opened projects (memory only)
  pinned: []      // projects added by ID (memory only)
};
const auth = { token: null, exp: 0, client: null, clientId: '', pending: null };
let appRunning = false;
let deferredInstall = null;
let refreshing = null;

const main = $('#main');

/* ================= errors ================= */
class ApiError extends Error {
  constructor(status, message, reason) { super(message); this.status = status; this.reason = reason || ''; }
}
class AuthError extends Error {}
class Cancelled extends Error {}

function friendly(e) {
  if (e instanceof AuthError) {
    const m = (e.message || '').toLowerCase();
    if (m.includes('popup_failed')) return 'The sign-in window was blocked. Allow pop-ups for this site, then try again.';
    if (m.includes('popup_closed') || m.includes('access_denied')) return 'Sign-in was cancelled.';
    if (m.includes('timeout') || m.includes('interaction') || m.includes('immediate')) return 'Your Google session expired. Tap Sign in to continue.';
    return 'Sign-in problem: ' + (e.message || 'unknown error');
  }
  if (e instanceof ApiError) {
    const m = e.message || '';
    const blob = m + ' ' + e.reason;
    if (/Drive API has not been used|drive\.googleapis\.com.*(disabled|not been used)/i.test(blob)) {
      return 'The Google Drive API is not enabled in your Google Cloud project. Enable "Google Drive API" in APIs & Services → Library, wait a minute, then retry.';
    }
    if (/Apps Script API has not been used|script\.googleapis\.com.*(disabled|not been used)/i.test(blob)) {
      return 'The Apps Script API is not enabled in your Google Cloud project. Enable "Google Apps Script API" in APIs & Services → Library, wait a minute, then retry.';
    }
    if (/User has not enabled the Apps Script API/i.test(blob)) {
      return 'Turn on "Google Apps Script API" at script.google.com/home/usersettings, then retry.';
    }
    if (e.status === 404) return 'Not found, or your account has no access to it. (' + m + ')';
    if (e.status === 403) return 'Google denied the request (403): ' + m;
    if (e.status === 429) return 'Google is rate-limiting requests. Wait a moment and retry.';
    return 'Google returned an error (' + e.status + '): ' + m;
  }
  if (!navigator.onLine || e instanceof TypeError) return 'Cannot reach Google. Check your internet connection and retry.';
  return (e && e.message) || String(e);
}

/* ================= toast / dialogs ================= */
function toast(msg, kind = '') {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  box.append(el);
  try { box.hidePopover(); } catch { /* not open */ }
  try { box.showPopover(); } catch { /* popover unsupported */ }
  const life = kind === 'err' ? 7000 : 3200;
  setTimeout(() => el.classList.add('out'), life);
  setTimeout(() => { el.remove(); if (!box.children.length) { try { box.hidePopover(); } catch { /* ignore */ } } }, life + 400);
}

const sheetEl = $('#sheet'), sheetBody = $('#sheetBody');
const dlgEl = $('#dlg'), dlgBody = $('#dlgBody');
const busyEl = $('#busy');
busyEl.addEventListener('cancel', (e) => e.preventDefault());
sheetEl.addEventListener('click', (e) => { if (e.target === sheetEl) closeSheet(); });
dlgEl.addEventListener('click', (e) => { if (e.target === dlgEl) dlgEl.close('0'); });

function openSheet(html) {
  sheetBody.innerHTML = html;
  if (!sheetEl.open) sheetEl.showModal();
  sheetBody.scrollTop = 0;
}
function closeSheet() { if (sheetEl.open) sheetEl.close(); }

function askConfirm({ title, message, ok = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    dlgBody.innerHTML = `<h2>${esc(title)}</h2><p class="muted">${esc(message)}</p>
      <div class="row end"><button class="btn text" data-r="0">Cancel</button>
      <button class="btn ${danger ? 'danger' : 'primary'}" data-r="1">${esc(ok)}</button></div>`;
    dlgEl.returnValue = '0';
    const done = () => { dlgEl.removeEventListener('close', done); resolve(dlgEl.returnValue === '1'); };
    dlgEl.addEventListener('close', done);
    dlgBody.querySelectorAll('button[data-r]').forEach((b) => { b.onclick = () => dlgEl.close(b.dataset.r); });
    if (!dlgEl.open) dlgEl.showModal();
  });
}

function askText({ title, label, value = '', ok = 'Save', placeholder = '', hint = '', validate }) {
  return new Promise((resolve) => {
    dlgBody.innerHTML = `<h2>${esc(title)}</h2>
      ${hint ? `<p class="muted small">${esc(hint)}</p>` : ''}
      <label class="field"><span>${esc(label)}</span>
      <input id="dlgInput" type="text" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" autocapitalize="sentences" spellcheck="false" enterkeyhint="done"></label>
      <p class="err" id="dlgErr" hidden></p>
      <div class="row end"><button class="btn text" data-r="0">Cancel</button><button class="btn primary" data-r="1">${esc(ok)}</button></div>`;
    dlgEl.returnValue = '0';
    const input = $('#dlgInput', dlgBody), errEl = $('#dlgErr', dlgBody);
    let result = null;
    const submit = () => {
      const v = input.value.trim();
      const err = validate ? validate(v) : '';
      if (err) { errEl.textContent = err; errEl.hidden = false; return; }
      result = v; dlgEl.close('1');
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    dlgBody.querySelector('[data-r="0"]').onclick = () => dlgEl.close('0');
    dlgBody.querySelector('[data-r="1"]').onclick = submit;
    const done = () => { dlgEl.removeEventListener('close', done); resolve(dlgEl.returnValue === '1' ? result : null); };
    dlgEl.addEventListener('close', done);
    if (!dlgEl.open) dlgEl.showModal();
    setTimeout(() => { input.focus(); input.select(); }, 60);
  });
}

async function withBusy(label, fn) {
  $('#busyText').textContent = label;
  if (!busyEl.open) busyEl.showModal();
  try { return await fn(); } finally { busyEl.close(); }
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const t = document.createElement('textarea');
    t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.append(t); t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* ignore */ }
    t.remove();
    if (!ok) throw new Error('Could not copy. Select the text and copy it manually.');
  }
  toast('Copied', 'ok');
}

/* ================= authentication ================= */
const getClientId = () => ls.get(K.client, '') || '';

function gisReady() {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    (function poll() {
      if (window.google && google.accounts && google.accounts.oauth2) return resolve();
      if (Date.now() - t0 > 15000) return reject(new AuthError('Google sign-in library could not load. Check your connection.'));
      setTimeout(poll, 150);
    })();
  });
}

async function requestToken({ prompt = '', hint = '', scope = '' } = {}) {
  await gisReady();
  const clientId = getClientId();
  if (!auth.client || auth.clientId !== clientId) {
    auth.clientId = clientId;
    auth.client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: BASE_SCOPE,
      callback: (resp) => {
        const p = auth.pending; auth.pending = null; if (!p) return;
        if (resp.error) p.reject(new AuthError(resp.error_description || resp.error));
        else p.resolve(resp);
      },
      error_callback: (err) => {
        const p = auth.pending; auth.pending = null;
        if (p) p.reject(new AuthError((err && (err.type || err.message)) || 'popup_closed'));
      }
    });
  }
  return new Promise((resolve, reject) => {
    auth.pending = { resolve, reject };
    const opts = { prompt };
    if (hint) opts.login_hint = hint;
    if (scope) { opts.scope = scope; opts.include_granted_scopes = true; }
    auth.client.requestAccessToken(opts);
  });
}

function applyToken(resp) {
  auth.token = resp.access_token;
  auth.exp = Date.now() + Math.max(60, (Number(resp.expires_in) || 3600) - 90) * 1000;
  try {
    const has = (s) => google.accounts.oauth2.hasGrantedAnyScope(resp, s, ...(IMPLIED_BY[s] || []));
    state.granted = new Set(ALL_SCOPES.filter(has));
    state.missingScopes = BASE_SCOPES.filter((s) => !has(s));
  } catch { state.granted = new Set(); state.missingScopes = []; }
}

async function ensureToken() {
  if (auth.token && Date.now() < auth.exp) return auth.token;
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const hint = (state.user && state.user.email) || '';
      const resp = await Promise.race([
        requestToken({ prompt: 'none', hint }),
        new Promise((_, rej) => setTimeout(() => rej(new AuthError('timeout')), 12000))
      ]);
      applyToken(resp);
      state.needsSignIn = false; updateBanner();
      return auth.token;
    } catch (e) {
      auth.token = null;
      state.needsSignIn = true; updateBanner();
      throw e instanceof AuthError ? e : new AuthError(e && e.message);
    } finally { refreshing = null; }
  })();
  return refreshing;
}

/* Ask for one extra permission, only at the moment a feature needs it. */
async function ensureScope(scope) {
  await ensureToken();
  if (state.granted.has(scope)) return;
  const ok = await askConfirm({ title: 'One more permission', message: SCOPE_WHY[scope], ok: 'Continue' });
  if (!ok) throw new Cancelled();
  const hint = (state.user && state.user.email) || '';
  const resp = await requestToken({ prompt: '', hint, scope });
  applyToken(resp);
  if (!state.granted.has(scope)) throw new Error('That permission was not granted, so nothing was changed. You can try again any time.');
}

async function api(url, { method = 'GET', body, retry = true } = {}) {
  const token = await ensureToken();
  const res = await fetch(url, {
    method,
    headers: { Authorization: 'Bearer ' + token, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  if (res.status === 401 && retry) {
    auth.token = null;
    return api(url, { method, body, retry: false });
  }
  if (!res.ok) {
    let msg = res.statusText || 'Request failed', reason = '';
    try {
      const j = await res.json();
      msg = (j.error && j.error.message) || msg;
      reason = (j.error && (j.error.status || (j.error.errors && j.error.errors[0] && j.error.errors[0].reason))) || '';
    } catch { /* non-JSON error body */ }
    throw new ApiError(res.status, msg, reason);
  }
  if (res.status === 204) return null;
  const txt = await res.text();
  return txt ? JSON.parse(txt) : null;
}

async function loadUser() {
  const u = await api('https://www.googleapis.com/oauth2/v3/userinfo');
  state.user = { email: u.email, name: u.name || u.email, picture: u.picture || '' };
}

function wipeAccountData() {
  state.projects = []; state.recent = []; state.pinned = [];
  state.projectsStatus = 'idle'; state.processes = null; state.processesError = '';
}

function signOutLocal() {
  auth.token = null; auth.exp = 0;
  wipeAccountData();
  state.user = null; state.needsSignIn = false;
  state.granted = new Set(); state.missingScopes = [];
  appRunning = false;
  updateBanner();
}

async function doSignIn({ other = false } = {}) {
  const hint = other ? '' : ((state.user && state.user.email) || '');
  const resp = await requestToken({ prompt: (other || !hint) ? 'select_account' : '', hint });
  applyToken(resp);
  const prev = state.user;
  await loadUser();
  if (prev && prev.email !== state.user.email) wipeAccountData();
  startApp();
}

/* ================= screens (setup / sign-in) ================= */
function setScreen(html) {
  const s = $('#screen');
  if (html === null) { s.hidden = true; s.innerHTML = ''; document.body.classList.remove('locked'); return; }
  s.innerHTML = html; s.hidden = false; s.scrollTop = 0;
  document.body.classList.add('locked');
}

function showSetup() {
  appRunning = false;
  setScreen(`<div class="screen-inner">
    <div class="brand-big">${ico('code')}</div>
    <h1>Connect Google Cloud</h1>
    <p class="muted">Google needs to know which app is asking you to sign in. Paste the OAuth Client ID from your own Google Cloud project. It is stored only on this phone.</p>
    <ol class="steps">
      <li>In Google Cloud, create an OAuth client of type <b>Web application</b>.</li>
      <li>Under <b>Authorized JavaScript origins</b>, add exactly this (no path, no trailing slash):
        <div class="codebox sel">${esc(location.origin)}</div></li>
      <li>Paste the Client ID below.</li>
    </ol>
    <label class="field"><span>OAuth Client ID</span>
      <input id="clientIdInput" type="text" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false"
        placeholder="1234567890-abc….apps.googleusercontent.com" value="${esc(getClientId())}"></label>
    <p class="err" id="setupErr" hidden></p>
    <button class="btn primary block" data-act="save-client">Save and continue</button>
    ${getClientId() ? '<button class="btn text block mt8" data-act="cancel-setup">Cancel</button>' : ''}
  </div>`);
}

function showSignin(msg = '') {
  appRunning = false;
  const hint = (state.user && state.user.email) || '';
  setScreen(`<div class="screen-inner">
    <div class="brand-big">${ico('code')}</div>
    <h1>Apps Script Studio</h1>
    <p class="muted">Your Google Apps Script projects, built for your phone. Sign in with Google to see your real projects.</p>
    <p class="err" id="signinErr" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
    <button class="btn primary block" id="signinBtn" data-act="signin">${hint ? 'Continue as ' + esc(hint) : 'Sign in with Google'}</button>
    ${hint ? '<button class="btn text block mt8" data-act="signin-other">Use another account</button>' : ''}
    <ul class="perm">
      <li>View your Apps Script projects and execution history</li>
      <li>View the names and dates of your script files in Google Drive (read only)</li>
      <li>Your name and email, to show which account is connected</li>
    </ul>
    <p class="small muted">Creating a project, or renaming or trashing one, asks for one extra permission the first time you use it.</p>
    <p class="small muted">Google never shares your password with this app. While the app is in Google's "Testing" mode you may see a "Google hasn't verified this app" page: tap Advanced, then Go to the app.</p>
    <button class="btn text block mt12" data-act="change-client">Change OAuth Client ID</button>
  </div>`);
}

/* ================= banner / progress ================= */
function updateBanner() {
  const b = $('#banner');
  if (!navigator.onLine) {
    b.className = 'warn'; b.textContent = 'You are offline. Saved data is shown; Google actions need a connection.'; b.hidden = false;
  } else if (state.needsSignIn && appRunning) {
    b.className = 'err';
    b.innerHTML = '<span>Your Google session expired.</span><button class="btn sm primary" data-act="reauth">Sign in</button>';
    b.hidden = false;
  } else { b.hidden = true; }
}
function updateProgress() {
  document.body.classList.toggle('loading', state.projectsStatus === 'loading' || state.processesLoading);
}

/* ================= data: projects ================= */
function normalizeScriptProject(r, extra = {}) {
  return {
    id: r.scriptId, name: r.title || '(untitled)', created: r.createTime, modified: r.updateTime || r.createTime,
    owner: (r.creator && (r.creator.name || r.creator.email)) || '', mine: false, shared: false,
    source: 'pinned', pinned: true, ...extra
  };
}

async function getProject(id) {
  const r = await api(`${SCRIPT}/projects/${encodeURIComponent(id)}`);
  return normalizeScriptProject(r);
}

async function fetchDriveProjects() {
  const out = [];
  let pageToken = '', guard = 0;
  do {
    const p = new URLSearchParams({
      q: "mimeType='application/vnd.google-apps.script' and trashed=false",
      pageSize: '200', orderBy: 'modifiedTime desc',
      supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
      fields: 'nextPageToken,files(id,name,createdTime,modifiedTime,shared,ownedByMe,owners(displayName,emailAddress),capabilities(canRename,canTrash))'
    });
    if (pageToken) p.set('pageToken', pageToken);
    const r = await api(`${DRIVE}/files?${p}`);
    for (const f of r.files || []) {
      const o = f.owners && f.owners[0];
      out.push({
        id: f.id, name: f.name || '(untitled)', created: f.createdTime, modified: f.modifiedTime,
        shared: !!f.shared, mine: !!f.ownedByMe, owner: o ? (o.displayName || o.emailAddress || '') : '',
        source: 'drive', pinned: false
      });
    }
    pageToken = r.nextPageToken || ''; guard++;
  } while (pageToken && guard < 50);
  return out;
}

async function loadProjects() {
  if (state.projectsStatus === 'loading') return;
  state.projectsStatus = 'loading'; state.projectsError = '';
  updateProgress(); refreshViews();
  try {
    const drive = await fetchDriveProjects();
    const ids = new Set(drive.map((p) => p.id));
    const extra = [];
    const pinned = state.pinned;
    await Promise.all(pinned.filter((p) => !ids.has(p.id)).map(async (p) => {
      try { extra.push(await getProject(p.id)); }
      catch (e) {
        if (e instanceof ApiError && (e.status === 404 || e.status === 403)) extra.push({ ...p, missing: true });
        else extra.push({ ...p, stale: true });
      }
    }));
    const keep = state.projects.filter((p) => p.justCreated && Date.now() - p.justCreated < 600000 && !ids.has(p.id) && !extra.some((x) => x.id === p.id));
    state.projects = [...drive, ...extra, ...keep];
    state.projectsStatus = 'ready';
      } catch (e) {
    state.projectsStatus = 'error'; state.projectsError = friendly(e);
  }
  updateProgress(); refreshViews();
}

async function loadProcesses() {
  if (state.processesLoading) return;
  state.processesLoading = true; state.processesError = '';
  updateProgress(); refreshViews();
  try {
    const r = await api(`${SCRIPT}/processes?pageSize=10`);
    state.processes = r && r.processes ? r.processes : [];
  } catch (e) { state.processesError = friendly(e); }
  state.processesLoading = false;
  updateProgress(); refreshViews();
}

function refreshAll() { loadProjects(); loadProcesses(); }

function touchRecent(p) {
  state.recent = [{ id: p.id, name: p.name, t: Date.now() }, ...state.recent.filter((x) => x.id !== p.id)].slice(0, 8);
}

function extractId(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/(?:\/d\/|\/projects\/)([A-Za-z0-9_-]{20,})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{20,}$/.test(s) ? s : '';
}

function visibleProjects() {
  const q = state.query.trim().toLowerCase();
  const a = state.projects.filter((p) => !q || p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q));
  const cmp = {
    'modified-desc': (x, y) => ts(y.modified) - ts(x.modified),
    'modified-asc': (x, y) => ts(x.modified) - ts(y.modified),
    'created-desc': (x, y) => ts(y.created) - ts(x.created),
    'name-asc': (x, y) => x.name.localeCompare(y.name, undefined, { sensitivity: 'base', numeric: true }),
    'name-desc': (x, y) => y.name.localeCompare(x.name, undefined, { sensitivity: 'base', numeric: true })
  }[state.sort] || ((x, y) => ts(y.modified) - ts(x.modified));
  return a.sort(cmp);
}

/* ================= project actions ================= */
async function createProject() {
  await ensureScope(SC.projectsWrite);
  const title = await askText({
    title: 'New project', label: 'Project name', value: 'Untitled project', ok: 'Create',
    validate: (v) => (v ? '' : 'Enter a name for the project.')
  });
  if (!title) return;
  const r = await withBusy('Creating project…', () => api(`${SCRIPT}/projects`, { method: 'POST', body: { title } }));
  const p = {
    id: r.scriptId, name: r.title || title, created: r.createTime, modified: r.updateTime || r.createTime,
    owner: (state.user && state.user.name) || '', mine: true, shared: false, source: 'drive', pinned: false, justCreated: Date.now()
  };
  state.projects = [p, ...state.projects.filter((x) => x.id !== p.id)];
  refreshViews();
  toast('Project created', 'ok');
  openProjectSheet(p.id);
}

async function addById() {
  const raw = await askText({
    title: 'Add project by ID', label: 'Script ID or editor link', ok: 'Add',
    hint: "For scripts attached to a Sheet, Doc or Form, which Drive does not list. Find the ID in the script's Project Settings, or paste its editor link.",
    validate: (v) => (extractId(v) ? '' : 'That does not look like a script ID or an Apps Script link.')
  });
  if (!raw) return;
  const id = extractId(raw);
  if (state.projects.some((p) => p.id === id)) { toast('Already in your list'); openProjectSheet(id); return; }
  const p = await withBusy('Checking project…', () => getProject(id));
  state.pinned = [p, ...state.pinned.filter((x) => x.id !== id)];
  state.projects.unshift(p); refreshViews();
  toast('Project added', 'ok');
  openProjectSheet(id);
}

function openProjectSheet(id) {
  const p = state.projects.find((x) => x.id === id);
  if (!p) return;
  touchRecent(p);
  const kind = p.pinned ? 'Added by ID' : 'Standalone script';
  openSheet(`
    <h2 class="sel">${esc(p.name)}</h2>
    ${p.missing ? '<p class="err">Google says this project is not accessible to your account any more.</p>' : ''}
    ${p.stale ? '<p class="muted small">Could not refresh this project just now; showing saved details.</p>' : ''}
    <dl class="kv">
      <div><dt>Script ID</dt><dd class="sel mono">${esc(p.id)}</dd></div>
      <div><dt>Type</dt><dd>${esc(kind)}</dd></div>
      <div><dt>Created</dt><dd>${esc(fmtDate(p.created))}</dd></div>
      <div><dt>Modified</dt><dd>${esc(fmtDate(p.modified))}</dd></div>
      ${p.owner ? `<div><dt>${p.pinned ? 'Creator' : 'Owner'}</dt><dd>${esc(p.owner)}</dd></div>` : ''}
      ${p.shared ? '<div><dt>Sharing</dt><dd>Shared</dd></div>' : ''}
    </dl>
    <div class="stack">
      <a class="btn primary" href="https://script.google.com/d/${encodeURIComponent(p.id)}/edit" target="_blank" rel="noopener">${ico('open')} Open in Apps Script</a>
      <button class="btn tonal" data-act="copy" data-text="${esc(p.id)}">${ico('copy')} Copy script ID</button>
      <button class="btn tonal" data-act="rename" data-id="${esc(p.id)}">${ico('edit')} Rename</button>
      ${p.pinned
        ? `<button class="btn outline-danger" data-act="unpin" data-id="${esc(p.id)}">Remove from this list</button>`
        : `<button class="btn outline-danger" data-act="trash" data-id="${esc(p.id)}">${ico('trash')} Move to Drive trash</button>`}
      <button class="btn text" data-act="close-sheet">Close</button>
    </div>`);
}

async function renameProject(id) {
  const p = state.projects.find((x) => x.id === id); if (!p) return;
  await ensureScope(SC.driveFull);
  const name = await askText({
    title: 'Rename project', label: 'Project name', value: p.name, ok: 'Rename',
    validate: (v) => (v ? '' : 'Enter a name for the project.')
  });
  if (!name || name === p.name) return;
  await withBusy('Renaming…', () => api(`${DRIVE}/files/${encodeURIComponent(id)}?supportsAllDrives=true`, { method: 'PATCH', body: { name } }));
  p.name = name; p.modified = new Date().toISOString();
  state.recent.forEach((r) => { if (r.id === id) r.name = name; });
  state.pinned.forEach((r) => { if (r.id === id) r.name = name; });
  refreshViews(); openProjectSheet(id);
  toast('Renamed', 'ok');
}

async function trashProject(id) {
  const p = state.projects.find((x) => x.id === id); if (!p) return;
  await ensureScope(SC.driveFull);
  const ok = await askConfirm({
    title: 'Move to Drive trash?', danger: true, ok: 'Move to trash',
    message: `"${p.name}" will be moved to your Google Drive trash. You can restore it from drive.google.com/drive/trash.`
  });
  if (!ok) return;
  await withBusy('Moving to trash…', () => api(`${DRIVE}/files/${encodeURIComponent(id)}?supportsAllDrives=true`, { method: 'PATCH', body: { trashed: true } }));
  state.projects = state.projects.filter((x) => x.id !== id);
  state.recent = state.recent.filter((r) => r.id !== id);
  refreshViews(); closeSheet();
  toast('Moved to Drive trash', 'ok');
}

function unpinProject(id) {
  state.pinned = state.pinned.filter((x) => x.id !== id);
  state.recent = state.recent.filter((r) => r.id !== id);
  state.projects = state.projects.filter((x) => x.id !== id);
  refreshViews(); closeSheet();
  toast('Removed from this list', 'ok');
}

/* ================= rendering ================= */
function avatar(u, cls = '') {
  if (u && u.picture) return `<img class="avatar ${cls}" src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer">`;
  const ch = ((u && (u.name || u.email)) || '?').trim().charAt(0).toUpperCase();
  return `<span class="avatar ${cls}">${esc(ch)}</span>`;
}

function projectItem(p) {
  const bits = ['Edited ' + ago(p.modified)];
  if (p.shared) bits.push('shared');
  if (p.pinned) bits.push('added by ID');
  if (p.missing) bits.push('not accessible');
  return `<button class="item" data-act="open-project" data-id="${esc(p.id)}">
    <span class="item-ico">${ico('code')}</span>
    <span class="item-main"><span class="item-title">${esc(p.name)}</span><span class="item-sub">${esc(bits.join(' · '))}</span></span>
    <span class="chev">${ico('chev')}</span></button>`;
}

const skeleton = (n) => Array.from({ length: n }, () => '<div class="skel"></div>').join('');

const PROC_STATUS = {
  COMPLETED: ['ok', 'Completed'], FAILED: ['err', 'Failed'], TIMED_OUT: ['err', 'Timed out'],
  CANCELED: ['warn', 'Canceled'], RUNNING: ['info', 'Running'], PAUSED: ['warn', 'Paused'],
  DELAYED: ['warn', 'Delayed'], UNKNOWN: ['', 'Unknown']
};
function processItem(p) {
  const st = PROC_STATUS[p.processStatus] || ['', String(p.processStatus || 'Unknown')];
  const type = String(p.processType || '').replace(/_/g, ' ').toLowerCase();
  const bits = [p.projectName, ago(p.startTime), fmtDur(p.duration)].filter(Boolean);
  return `<div class="item"><span class="item-main"><span class="item-title">${esc(p.functionName || '(no function name)')}</span>
    <span class="item-sub">${esc(bits.join(' · '))}${type ? ' · ' + esc(type) : ''}</span></span>
    <span class="chip ${st[0]}">${esc(st[1])}</span></div>`;
}

function renderHome() {
  main.innerHTML = `
    <section class="card row-card" id="h-account"></section>
    <form class="searchbar" id="homeSearch" role="search">
      <span class="si">${ico('search')}</span>
      <input id="homeQ" type="search" placeholder="Search projects" enterkeyhint="search" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Search projects">
    </form>
    <div class="actions-grid">
      <button class="tile" data-act="new-project">${ico('add')}<span>New project</span></button>
      <button class="tile" data-act="add-id">${ico('link')}<span>Add by ID</span></button>
      <button class="tile" data-act="refresh-all">${ico('refresh')}<span>Refresh</span></button>
      <a class="tile" href="https://script.google.com/home" target="_blank" rel="noopener">${ico('open')}<span>Apps Script site</span></a>
    </div>
    <div class="stats" id="h-stats"></div>
    <h2 class="sec">Recently opened</h2><div class="list" id="h-recent"></div>
    <h2 class="sec">Recently modified</h2><div class="list" id="h-modified"></div>
    <div class="sec-row"><h2 class="sec">Recent executions</h2>
      <button class="icon-btn" data-act="refresh-runs" aria-label="Refresh executions">${ico('refresh')}</button></div>
    <div class="list" id="h-runs"></div>`;
  updateHome();
}

function updateHome() {
  if (!$('#h-account')) return;
  const u = state.user || {};
  const loading = state.projectsStatus === 'loading' || state.projectsStatus === 'idle';
  const total = state.projects.length;
  $('#h-account').innerHTML = `${avatar(u)}<div class="grow"><span class="item-title sel">${esc(u.name || '')}</span>
    <span class="item-sub sel">${esc(u.email || '')}</span></div>`;
  const week = state.projects.filter((p) => Date.now() - ts(p.modified) < 7 * 864e5).length;
  const have = total > 0 || !loading;
  $('#h-stats').innerHTML = `<div class="stat"><b>${have ? total : '…'}</b><span>Projects</span></div>
    <div class="stat"><b>${have ? week : '…'}</b><span>Edited in the last 7 days</span></div>`;

  const recent = state.recent.map((r) => state.projects.find((p) => p.id === r.id)).filter(Boolean).slice(0, 5);
  $('#h-recent').innerHTML = recent.length ? recent.map(projectItem).join('')
    : (loading && !total ? skeleton(1) : '<div class="notice">Projects you open will appear here.</div>');

  const mod = [...state.projects].sort((a, b) => ts(b.modified) - ts(a.modified)).slice(0, 5);
  $('#h-modified').innerHTML = mod.length ? mod.map(projectItem).join('')
    : (loading ? skeleton(3) : '<div class="notice">No projects yet. Create one with New project.</div>');

  let runs = '';
  if (state.processesError) runs += `<div class="notice err"><b>Could not load executions</b><p>${esc(state.processesError)}</p></div>`;
  if (state.processes === null && !state.processesError) runs += state.processesLoading ? skeleton(2) : '';
  else if (state.processes && state.processes.length) runs += state.processes.slice(0, 5).map(processItem).join('');
  else if (state.processes && !state.processesError) runs += '<div class="notice">Google returned no recent executions for your account.</div>';
  $('#h-runs').innerHTML = runs;
}

function renderProjects() {
  const opts = [['modified-desc', 'Recently modified'], ['modified-asc', 'Oldest modified'], ['created-desc', 'Newest created'], ['name-asc', 'Name A to Z'], ['name-desc', 'Name Z to A']]
    .map(([v, l]) => `<option value="${v}" ${state.sort === v ? 'selected' : ''}>${l}</option>`).join('');
  main.innerHTML = `
    <div class="toolbar">
      <div class="searchbar grow"><span class="si">${ico('search')}</span>
        <input id="q" type="search" value="${esc(state.query)}" placeholder="Search name or ID" enterkeyhint="search" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Search projects"></div>
      <button class="icon-btn" data-act="refresh-projects" aria-label="Refresh projects">${ico('refresh')}</button>
    </div>
    <div class="toolbar2">
      <label class="select"><span class="sr">Sort projects</span><select id="sort">${opts}</select></label>
      <button class="btn tonal sm" data-act="add-id">${ico('link')} Add by ID</button>
    </div>
    <div id="plist"></div>
    <button class="fab" data-act="new-project">${ico('add')}<span>New project</span></button>`;
  updateProjectList();
}

function updateProjectList() {
  const box = $('#plist'); if (!box) return;
  const st = state.projectsStatus, total = state.projects.length;
  let html = '';
  if (st === 'error') {
    html += `<div class="notice err"><b>Could not load projects</b><p>${esc(state.projectsError)}</p>
      <button class="btn tonal sm" data-act="refresh-projects">Retry</button></div>`;
  }
  const items = visibleProjects();
  if (!total && (st === 'idle' || st === 'loading')) html += skeleton(5);
  else if (!total && st === 'ready') {
    html += `<div class="empty"><b>No standalone projects found</b>
      <p>Create a project, or use Add by ID for a script attached to a Sheet, Doc or Form. Drive does not list those.</p>
      <button class="btn primary" data-act="new-project">${ico('add')} New project</button></div>`;
  } else if (total && !items.length) {
    html += `<div class="empty"><b>No matches</b><p>Nothing matches "${esc(state.query)}".</p></div>`;
  } else if (total) {
    html += `<p class="count">${items.length === total ? total + ' project' + (total === 1 ? '' : 's') : items.length + ' of ' + total}</p>
      <div class="list">${items.map(projectItem).join('')}</div>`;
  }
  box.innerHTML = html;
}

function renderSettings() {
  const u = state.user || {};
  const cur = ls.get(K.size, 'normal');
  const sizes = [['normal', 'Normal'], ['large', 'Large'], ['xl', 'Extra large']];
  const standalone = matchMedia('(display-mode: standalone)').matches;
  const cid = getClientId();
  main.innerHTML = `
    <section class="card row-card">${avatar(u)}<div class="grow"><span class="item-title sel">${esc(u.name || '')}</span>
      <span class="item-sub sel">${esc(u.email || '')}</span></div></section>
    ${state.missingScopes.length ? `<div class="warnbox">Some permissions were not granted, so parts of the app may fail. Sign out and sign in again, and keep every permission checked.</div>` : ''}
    <div class="stack">
      <button class="btn tonal" data-act="switch">Switch account</button>
      <button class="btn tonal" data-act="signout">Sign out</button>
      <button class="btn outline-danger" data-act="revoke">Revoke access</button>
    </div>
    <h2 class="sec">Text size</h2>
    <div class="seg" role="group" aria-label="Text size">
      ${sizes.map(([v, l]) => `<button data-act="set-size" data-size="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}
    </div>
    <h2 class="sec">App</h2>
    <div class="card"><dl class="kv">
      <div><dt>Version</dt><dd>${esc(APP_VERSION)}</dd></div>
      <div><dt>Mode</dt><dd>${standalone ? 'Installed app' : 'Browser tab'}</dd></div>
      <div><dt>Origin</dt><dd class="sel">${esc(location.origin)}</dd></div>
      <div><dt>Client ID</dt><dd class="sel mono">${esc(cid ? cid.slice(0, 12) + '…' + cid.slice(-26) : 'not set')}</dd></div>
    </dl></div>
    <div class="stack">
      ${deferredInstall ? `<button class="btn primary" data-act="install">Install app</button>` : ''}
      <button class="btn tonal" data-act="change-client">Change OAuth Client ID</button>
    </div>
    <h2 class="sec">Permissions</h2>
    <div class="card"><dl class="kv">
      <div><dt>View projects, runs, Drive file names</dt><dd>${state.missingScopes.length ? 'Incomplete' : 'Granted'}</dd></div>
      <div><dt>Create projects</dt><dd>${state.granted.has(SC.projectsWrite) ? 'Granted' : 'Asked when needed'}</dd></div>
      <div><dt>Rename or trash in Drive</dt><dd>${state.granted.has(SC.driveFull) ? 'Granted' : 'Asked when needed'}</dd></div>
    </dl></div>
    <h2 class="sec">Privacy</h2>
    <p class="muted small note-pad">Your name, email, picture, project list and access token are kept in memory only and vanish when you close the app. Only your Client ID, text size and sort order are saved on this phone.</p>
    <button class="btn tonal" data-act="clear-cache">Clear session data</button>
    <h2 class="sec">Google links</h2>
    <div class="card linklist">
      <a href="https://script.google.com/home/usersettings" target="_blank" rel="noopener"><span>Apps Script API setting</span>${ico('open')}</a>
      <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener"><span>Apps with access to your account</span>${ico('open')}</a>
      <a href="https://console.cloud.google.com/apis/library" target="_blank" rel="noopener"><span>Google Cloud API library</span>${ico('open')}</a>
    </div>`;
}

const VIEWS = {
  home: { title: 'Apps Script Studio', render: renderHome },
  projects: { title: 'Projects', render: renderProjects },
  settings: { title: 'Settings', render: renderSettings }
};

function refreshViews() {
  if (state.view === 'home') updateHome();
  if (state.view === 'projects') updateProjectList();
}

function render() {
  const v = VIEWS[state.view] || VIEWS.home;
  $('#title').textContent = v.title;
  document.querySelectorAll('#nav button').forEach((b) => {
    const on = b.dataset.view === state.view;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('#avatarBtn').innerHTML = avatar(state.user);
  main.innerHTML = '';
  v.render();
  main.scrollTop = 0;
}

function go(view) {
  if (!VIEWS[view]) view = 'home';
  state.view = view;
  if (location.hash !== '#/' + view) location.hash = '#/' + view;
  render();
}

window.addEventListener('hashchange', () => {
  if (!appRunning) return;
  const v = location.hash.replace('#/', '') || 'home';
  const next = VIEWS[v] ? v : 'home';
  if (next !== state.view) { state.view = next; render(); }
});

/* ================= app start ================= */
function startApp() {
  appRunning = true;
  setScreen(null);
  const v = location.hash.replace('#/', '');
  state.view = VIEWS[v] ? v : 'home';
  render();
  updateBanner();
  refreshAll();
}

function applyTextSize() { document.documentElement.dataset.size = ls.get(K.size, 'normal'); }

/* ================= actions (delegated clicks) ================= */
const ACTIONS = {
  nav: (el) => go(el.dataset.view),
  'close-sheet': () => closeSheet(),
  copy: (el) => copyText(el.dataset.text),
  'open-project': (el) => openProjectSheet(el.dataset.id),
  'new-project': () => createProject(),
  'add-id': () => addById(),
  rename: (el) => renameProject(el.dataset.id),
  trash: (el) => trashProject(el.dataset.id),
  unpin: (el) => unpinProject(el.dataset.id),
  'refresh-all': () => { refreshAll(); toast('Refreshing…'); },
  'refresh-projects': () => loadProjects(),
  'refresh-runs': () => loadProcesses(),

  'save-client': () => {
    const v = ($('#clientIdInput').value || '').trim();
    const err = $('#setupErr');
    if (!/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/i.test(v)) {
      err.textContent = 'That does not look like a Client ID. It ends with .apps.googleusercontent.com';
      err.hidden = false; return;
    }
    if (v !== getClientId()) { signOutLocal(); auth.client = null; }
    ls.set(K.client, v);
    showSignin();
  },
  'cancel-setup': () => { if (state.user && auth.token && Date.now() < auth.exp) startApp(); else showSignin(); },
  'change-client': () => showSetup(),

  signin: async (el) => {
    el.disabled = true; const label = el.textContent; el.textContent = 'Signing in…';
    try { await doSignIn(); }
    catch (e) { showSignin(friendly(e)); }
    finally { if (el.isConnected) { el.disabled = false; el.textContent = label; } }
  },
  'signin-other': async (el) => {
    el.disabled = true;
    try { await doSignIn({ other: true }); }
    catch (e) { showSignin(friendly(e)); }
  },
  reauth: async () => {
    try {
      const resp = await requestToken({ prompt: '', hint: (state.user && state.user.email) || '' });
      applyToken(resp); state.needsSignIn = false; updateBanner(); refreshAll();
    } catch (e) { toast(friendly(e), 'err'); }
  },
  signout: async () => {
    const ok = await askConfirm({
      title: 'Sign out?', ok: 'Sign out',
      message: 'This clears the project list and the projects you added by ID from memory. Your Google projects are not affected.'
    });
    if (!ok) return;
    signOutLocal(); showSignin(); toast('Signed out');
  },
  switch: async () => {
    const ok = await askConfirm({
      title: 'Switch account?', ok: 'Switch',
      message: 'Data for the current account is cleared from memory, then you choose another Google account.'
    });
    if (!ok) return;
    signOutLocal();
    try { await doSignIn({ other: true }); }
    catch (e) { showSignin(friendly(e)); }
  },
  revoke: async () => {
    const ok = await askConfirm({
      title: 'Revoke access?', danger: true, ok: 'Revoke',
      message: 'Google will remove this app\'s access to your account. You can sign in again later and grant it again.'
    });
    if (!ok) return;
    let tok = auth.token;
    if (!tok || Date.now() >= auth.exp) { try { tok = await ensureToken(); } catch { tok = null; } }
    if (!tok) { toast('Sign in first, or remove the app at myaccount.google.com/permissions', 'err'); return; }
    await new Promise((resolve) => google.accounts.oauth2.revoke(tok, resolve));
    signOutLocal(); showSignin(); toast('Access revoked', 'ok');
  },
  'set-size': (el) => { ls.set(K.size, el.dataset.size); applyTextSize(); renderSettings(); },
  'clear-cache': async () => {
    const ok = await askConfirm({
      title: 'Clear session data?', ok: 'Clear',
      message: 'Forgets recently opened projects and projects you added by ID for this session, then reloads your list from Google. Your Google projects are not affected.'
    });
    if (!ok) return;
    wipeAccountData(); refreshViews(); refreshAll(); toast('Session data cleared', 'ok');
  },
  install: async () => {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    try { await deferredInstall.userChoice; } catch { /* ignore */ }
    deferredInstall = null;
    if (state.view === 'settings') renderSettings();
  }
};

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.act];
  if (!fn) return;
  try { await fn(el, e); }
  catch (err) { if (err instanceof Cancelled) return; console.error(err); toast(friendly(err), 'err'); }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'q') { state.query = e.target.value; updateProjectList(); }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'sort') { state.sort = e.target.value; ls.set(K.sort, state.sort); updateProjectList(); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'q') e.target.blur();
});
document.addEventListener('submit', (e) => {
  if (e.target.id === 'homeSearch') {
    e.preventDefault();
    state.query = $('#homeQ').value;
    if (document.activeElement) document.activeElement.blur();
    go('projects');
  }
});

/* keyboard: hide the bottom bar while typing */
document.addEventListener('focusin', (e) => { if (e.target.matches && e.target.matches('input,textarea')) document.body.classList.add('kb'); });
document.addEventListener('focusout', () => {
  setTimeout(() => {
    const a = document.activeElement;
    if (!a || !a.matches || !a.matches('input,textarea')) document.body.classList.remove('kb');
  }, 120);
});

window.addEventListener('online', updateBanner);
window.addEventListener('offline', updateBanner);
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); deferredInstall = e;
  if (appRunning && state.view === 'settings') renderSettings();
});

/* ================= boot ================= */
function boot() {
  applyTextSize();
  LEGACY_KEYS.forEach((k) => { ls.del(k); try { sessionStorage.removeItem(k); } catch { /* ignore */ } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!getClientId()) { showSetup(); return; }
  showSignin();
}
boot();
})();
