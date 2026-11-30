import {
  LIMITS, MODE_MIN_INTERVAL_SEC, NOTIFICATION,
  notificationBody, formatBRL, digitsToCents, validateSettings, intervalToMs,
  formatDuration, formatSeconds, pickAmount, VARIATION,
} from './shared/rules.js';

const API = (window.SIMULADOR_CONFIG?.apiBase || '').replace(/\/$/, '');
const KEYS = { settings: 'simulador:settings:v1', run: 'simulador:run:v1', history: 'simulador:history:v1', token: 'simulador:token:v1' };
const HISTORY_MAX = 200;
const MAX_BATCH_PER_TICK = 1000; // prévia em velocidade máxima
const POLL_MS = 3000;

const $ = (id) => document.getElementById(id);

// ---------- armazenamento seguro (pode falhar em aba anônima ou com armazenamento cheio) ----------
const storage = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  },
  del(key) { try { localStorage.removeItem(key); } catch { /* ignora */ } },
};

// ---------- estado ----------
const DEFAULT_SETTINGS = { mode: 'preview', total: 10, intervalValue: 5, intervalUnit: 'sec', amountCents: 29700, speed: '1', sound: true, vary: false, amountsCents: [29700, 49700], instant: false, volume: 200, backgroundTrack: false };
let settings = { ...DEFAULT_SETTINGS, ...storage.get(KEYS.settings, {}) };
let serverConfig = { pushEnabled: false, vapidPublicKey: null, limits: { minIntervalSec: { ...MODE_MIN_INTERVAL_SEC } } };
let run = idleRun();
let history = storage.get(KEYS.history, []);
let swReg = null;
let mainTimer = null; // ÚNICO temporizador de envio no navegador
let uiTimer = null; // ÚNICO temporizador de interface (contagem regressiva)
let pollTimer = null; // consulta ao servidor no modo Web Push
let serverOffset = 0;
let lastRunSave = 0;
let deferredInstall = null;

function idleRun() {
  return { mode: null, status: 'idle', total: 0, sent: 0, intervalMs: 0, amountCents: 0, nextAt: null, remainingMs: null, jobId: null, error: null };
}

// ---------- utilidades ----------
const nf = new Intl.NumberFormat('pt-BR');
const fmtInt = (n) => nf.format(n);
const fmtTime = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const notifSupported = 'Notification' in window && 'serviceWorker' in navigator;
const pushSupported = notifSupported && 'PushManager' in window;

function minIntervalFor(mode) {
  return Math.max(MODE_MIN_INTERVAL_SEC[mode], Number(serverConfig.limits?.minIntervalSec?.[mode]) || 0);
}

function effectiveSpeed() {
  return settings.speed === 'max' ? Infinity : Math.max(1, Number(settings.speed) || 1);
}

async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = storage.get(KEYS.token, null);
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Sem conexão com o servidor. Verifique a internet.');
  }
  let data = {};
  try { data = await res.json(); } catch { /* resposta sem JSON */ }
  if (!res.ok) {
    const err = new Error(data.error || `Erro ${res.status} no servidor.`);
    err.status = res.status;
    err.details = data.details;
    throw err;
  }
  if (data.serverNow) serverOffset = data.serverNow - Date.now();
  return data;
}

function fallbackImages(root = document) {
  root.querySelectorAll('img[data-fallback]').forEach((img) => {
    img.addEventListener('error', () => { if (img.src !== new URL(img.dataset.fallback, location.href).href) img.src = img.dataset.fallback; }, { once: true });
  });
}

// ---------- formulário ----------
const form = $('settingsForm');
const amountInput = $('amount');

function readForm() {
  const fd = new FormData(form);
  return {
    mode: fd.get('mode'),
    total: Number(String($('total').value).replace(/\D/g, '')),
    intervalValue: Number(String($('intervalValue').value).replace(',', '.')),
    intervalUnit: fd.get('intervalUnit'),
    amountCents: digitsToCents(amountInput.value),
    speed: fd.get('speed'),
    sound: $('sound').checked,
    vary: $('vary').checked,
    instant: $('instant').checked,
    volume: Number($('volume').value) || 200,
    backgroundTrack: $('backgroundTrack').checked,
    amountsCents: [...document.querySelectorAll('.vary-amount')].map((el) => digitsToCents(el.value)),
  };
}

// ---------- variação de valor ----------
function renderVaryList() {
  const list = $('varyList');
  const amounts = settings.amountsCents?.length >= VARIATION.min ? settings.amountsCents : [settings.amountCents || 29700, 49700];
  list.replaceChildren(...amounts.map((cents, i) => {
    const row = document.createElement('div');
    row.className = 'vary-row';
    row.innerHTML = '<div class="money"><span>R$</span><input class="vary-amount" type="text" inputmode="numeric" autocomplete="off"></div><button type="button" class="btn ghost remove" aria-label="Remover valor">×</button>';
    const input = row.querySelector('input');
    input.value = formatBRL(cents);
    input.setAttribute('aria-label', `Valor ${i + 1}`);
    const remove = row.querySelector('button');
    remove.disabled = amounts.length <= VARIATION.min;
    remove.addEventListener('click', () => {
      settings = readForm();
      settings.amountsCents.splice(i, 1);
      renderVaryList();
      onFormChange();
    });
    return row;
  }));
  $('addAmountBtn').disabled = amounts.length >= VARIATION.max;
}

function applyVaryVisibility() {
  const on = $('vary').checked;
  $('varyList').hidden = !on;
  $('addAmountBtn').hidden = !on;
  $('singleAmountField').hidden = on;
}

$('vary').addEventListener('change', () => {
  if ($('vary').checked) {
    // Começa com o valor atual + um segundo valor, se ainda não houver lista.
    const cur = digitsToCents(amountInput.value) || 29700;
    if (!(settings.amountsCents?.length >= VARIATION.min)) settings.amountsCents = [cur, cur === 49700 ? 29700 : 49700];
    renderVaryList();
  }
  applyVaryVisibility();
});

$('addAmountBtn').addEventListener('click', () => {
  settings = readForm();
  if (settings.amountsCents.length >= VARIATION.max) return;
  settings.amountsCents.push(0);
  renderVaryList();
  onFormChange();
  const inputs = document.querySelectorAll('.vary-amount');
  inputs[inputs.length - 1]?.focus();
});

$('varyList').addEventListener('input', (e) => {
  const el = e.target.closest('.vary-amount');
  if (!el) return;
  el.value = formatBRL(Math.min(digitsToCents(el.value), LIMITS.amountMaxCents * 10));
  el.setSelectionRange(el.value.length, el.value.length);
});

function settingsForValidation(s = settings) {
  const { amountsCents, ...rest } = s;
  return s.vary ? { ...rest, amountsCents } : rest;
}

function writeForm(s) {
  const modeInput = form.querySelector(`input[name="mode"][value="${s.mode}"]`);
  if (modeInput) modeInput.checked = true;
  $('total').value = s.total;
  $('intervalValue').value = s.intervalValue;
  form.querySelector(`input[name="intervalUnit"][value="${s.intervalUnit}"]`).checked = true;
  form.querySelector(`input[name="speed"][value="${s.speed}"]`).checked = true;
  amountInput.value = formatBRL(s.amountCents);
  $('sound').checked = s.sound !== false;
  $('vary').checked = Boolean(s.vary);
  $('instant').checked = Boolean(s.instant);
  $('volume').value = s.volume ?? 200;
  $('backgroundTrack').checked = s.backgroundTrack === true;
  $('volumeLabel').textContent = `${$('volume').value}%`;
  renderVaryList();
  applyVaryVisibility();
}

function currentValidation() {
  return validateSettings(settingsForValidation(), { minIntervalSec: minIntervalFor(settings.mode) });
}

function showErrors(errors) {
  for (const f of ['total', 'interval', 'amount']) {
    const target = f === 'amount' && settings.vary ? 'amounts' : f;
    $(`err-${target}`).textContent = errors[f] || '';
    if (f === 'amount') $(`err-${settings.vary ? 'amount' : 'amounts'}`).textContent = '';
    const input = f === 'interval' ? $('intervalValue') : f === 'amount' ? amountInput : $('total');
    input.setAttribute('aria-invalid', errors[f] ? 'true' : 'false');
  }
  const bad = settings.vary && errors.amount;
  document.querySelectorAll('.vary-amount').forEach((el) => {
    const c = digitsToCents(el.value);
    el.closest('.money').querySelector('input').setAttribute('aria-invalid', bad && (c < LIMITS.amountMinCents || c > LIMITS.amountMaxCents) ? 'true' : 'false');
  });
}

function savePrefsForSW() {
  // O service worker lê esta preferência para silenciar a notificação do sistema com o app aberto.
  caches.open('simulador-meta')
    .then((c) => c.put('/__meta/prefs', new Response(JSON.stringify({ sound: settings.sound !== false }))))
    .catch(() => {});
}

function onFormChange() {
  settings = readForm();
  storage.set(KEYS.settings, settings);
  savePrefsForSW();
  renderSettings();
  renderControls();
}

function renderSettings() {
  const v = currentValidation();
  showErrors(v.errors);
  const shown = settings.vary ? settings.amountsCents.filter((c) => c > 0) : [settings.amountCents];
  $('previewBody').textContent = notificationBody(shown[0] || 0);
  $('previewVary').hidden = !settings.vary;
  $('previewVary').textContent = settings.vary ? `Valores sorteados entre: ${shown.map((c) => `R$\u00a0${formatBRL(c)}`).join(' · ')}` : '';
  $('intervalHint').textContent = `Mínimo neste modo: ${formatSeconds(minIntervalFor(settings.mode))}. Máximo: 1440 min.`;
  const minS = minIntervalFor(settings.mode);
  $('intervalValue').min = settings.intervalUnit === 'min' ? minS / 60 : settings.intervalUnit === 'ms' ? Math.round(minS * 1000) : minS;

  $('intervalField').hidden = settings.instant;
  $('speedField').hidden = settings.mode !== 'preview' || settings.instant;
  const pushRate = serverConfig.limits?.maxPushPerSecond || 50;
  if (v.ok && settings.instant) {
    const n = v.value.total;
    $('estimate').textContent = settings.mode === 'push'
      ? `Envio instantâneo: ${fmtInt(n)} notificaç${n === 1 ? 'ão' : 'ões'} em cerca de ${formatDuration((n / pushRate) * 1000 + 2000)} (o servidor envia até ${pushRate} por segundo).`
      : `Envio instantâneo: ${fmtInt(n)} notificaç${n === 1 ? 'ão' : 'ões'} de uma vez.`;
  } else if (v.ok) {
    let duration = (v.value.total - 1) * v.value.intervalMs;
    if (settings.mode === 'preview') duration = Number.isFinite(effectiveSpeed()) ? duration / effectiveSpeed() : 0;
    $('estimate').textContent = settings.mode === 'preview' && !Number.isFinite(effectiveSpeed())
      ? `Duração estimada: alguns segundos (${fmtInt(v.value.total)} notificações).`
      : `Duração estimada: ${formatDuration(duration)} para ${fmtInt(v.value.total)} notificaç${v.value.total === 1 ? 'ão' : 'ões'}.`;
  } else {
    $('estimate').textContent = '';
  }

  const warn = $('bigWarning');
  if (settings.mode === 'device') {
    warn.hidden = false;
    warn.textContent = 'Este modo só funciona com o site aberto na tela. Se você sair para a tela inicial ou bloquear o celular, o navegador para de enviar. Para receber fora do site, use Web Push (site fechado).';
  } else if (settings.mode === 'push' && isIOS && !isStandalone) {
    warn.hidden = false;
    warn.textContent = 'No iPhone, o Web Push só funciona com o site adicionado à Tela de Início. Veja as instruções no topo da página.';
  } else if (settings.instant && settings.mode !== 'preview') {
    warn.hidden = false;
    warn.textContent = 'Muitas notificações de uma vez: o iPhone costuma empilhar, agrupar ou descartar parte delas, e pode tocar o som só algumas vezes.';
  } else if (settings.mode === 'push' && v.ok && v.value.intervalMs < 1000 / (serverConfig.limits?.maxPushPerSecond || 50)) {
    warn.hidden = false;
    warn.textContent = `Intervalo menor que o ritmo máximo do servidor: as notificações vão sair a até ${serverConfig.limits?.maxPushPerSecond || 10} por segundo. O iPhone costuma agrupar ou atrasar notificações muito seguidas.`;
  } else if (settings.mode !== 'preview' && settings.total > 500) {
    warn.hidden = false;
    warn.textContent = settings.mode === 'push'
      ? 'Quantidades grandes por Web Push levam muito tempo (o servidor respeita o intervalo mínimo) e o sistema pode agrupar ou descartar notificações. Para ver milhares rapidamente, use a Prévia no site.'
      : 'Com muitas notificações reais o sistema pode agrupar, silenciar ou bloquear os avisos. Para testar grandes quantidades, prefira a Prévia no site.';
  } else if (settings.mode === 'push' && !serverConfig.pushEnabled) {
    warn.hidden = false;
    warn.textContent = 'O servidor de Web Push não está disponível ou não foi configurado. Use os outros modos ou siga as instruções do README.';
  } else {
    warn.hidden = true;
  }
}

amountInput.addEventListener('input', () => {
  const cents = digitsToCents(amountInput.value);
  amountInput.value = formatBRL(Math.min(cents, LIMITS.amountMaxCents * 10));
  amountInput.setSelectionRange(amountInput.value.length, amountInput.value.length);
});
form.addEventListener('input', onFormChange);
form.addEventListener('change', onFormChange);
form.addEventListener('submit', (e) => e.preventDefault());

function setFormDisabled(disabled) {
  form.querySelectorAll('input').forEach((el) => {
    if (el.name === 'speed' || el.name === 'sound' || el.name === 'volume' || el.name === 'backgroundTrack') return; // podem mudar durante o envio
    el.disabled = disabled;
  });
}

form.querySelectorAll('input[name="speed"]').forEach((el) => el.addEventListener('change', () => {
  // Ao mudar a velocidade durante a prévia, reprograma a próxima a partir de agora.
  if (run.mode === 'preview' && run.status === 'running') {
    settings = readForm();
    run.nextAt = Date.now() + previewStepMs();
    scheduleLocal();
  }
}));

// ---------- histórico ----------
const historyEl = $('history');

function addHistory(entries) {
  if (!entries.length) return;
  const keys = new Set(history.map((h) => h.key));
  const fresh = entries.filter((e) => !keys.has(e.key));
  if (!fresh.length) return;
  history = fresh.concat(history).sort((a, b) => b.at - a.at).slice(0, HISTORY_MAX);
  storage.set(KEYS.history, history);
  scheduleHistoryRender();
}

let historyRenderPending = false;
function scheduleHistoryRender() {
  if (historyRenderPending) return;
  historyRenderPending = true;
  requestAnimationFrame(() => { historyRenderPending = false; renderHistory(); });
}

function renderHistory() {
  const frag = document.createDocumentFragment();
  for (const h of history) {
    const li = document.createElement('li');
    if (h.summary) {
      li.innerHTML = '<span class="summary"></span>';
      li.firstChild.textContent = h.summary;
    } else {
      const seq = document.createElement('span'); seq.className = 'seq'; seq.textContent = `#${fmtInt(h.seq)}`;
      const txt = document.createElement('span'); txt.textContent = `R$ ${formatBRL(h.amountCents)}`;
      const badge = document.createElement('span'); badge.className = 'badge'; badge.textContent = ({ preview: 'prévia', device: 'aparelho', push: 'push', test: 'teste' })[h.mode] || h.mode;
      txt.append(badge);
      const when = document.createElement('span'); when.className = 'when'; when.textContent = fmtTime(h.at);
      li.append(seq, txt, when);
    }
    frag.append(li);
  }
  historyEl.replaceChildren(frag);
  $('historyEmpty').hidden = history.length > 0;
}

$('clearHistoryBtn').addEventListener('click', () => {
  history = [];
  storage.set(KEYS.history, history);
  renderHistory();
});

// ---------- som "tlim tlim" (sintetizado, sem arquivo de áudio) ----------
let audioCtx = null;
let lastSoundAt = 0;

// ---------- som em segundo plano (Web Push) ----------
// O iPhone não deixa o site escolher o som da notificação. Como alternativa, ao iniciar um envio
// por Web Push montamos uma faixa de áudio com o som de venda no mesmo ritmo das notificações e
// tocamos num elemento <audio>, que o iPhone costuma continuar tocando fora do app.
const BG_MAX_SECONDS = 15 * 60; // faixa de até 15 min (acima disso, repete)
const BG_LEAD_MS = 1200; // atraso médio até a notificação chegar ao aparelho
const BG_RATE = 22050;
const bgAudio = new Audio();
bgAudio.preload = 'auto';
bgAudio.setAttribute('playsinline', '');
let bgUrl = null;
let bgJobId = null;

function silentWavUrl() {
  return URL.createObjectURL(encodeWav(new Float32Array(BG_RATE / 10), BG_RATE));
}

function unlockBackgroundAudio() {
  // Precisa acontecer dentro do toque em "Iniciar" para o iPhone liberar o play() depois.
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    if (!bgAudio.getAttribute('src')) bgAudio.src = silentWavUrl();
    // Clipe silencioso de 0,1 s: ao terminar, o 'ended' libera o player se nenhum envio começou.
    bgAudio.play().catch(() => {});
  } catch { /* opcional */ }
}

function encodeWav(samples, rate) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const x = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

async function buildBackgroundTrack({ total, intervalMs, instant }) {
  await loadSaleSound();
  if (!saleBuffer) return null;
  const rate = serverConfig.limits?.maxPushPerSecond || 50;
  // Sons muito próximos viram ruído: no mínimo 150 ms entre um e outro.
  const spacing = Math.max(150, instant ? 1000 / rate : intervalMs);
  const lead = BG_LEAD_MS / 1000;
  const clip = saleBuffer.duration;
  let count = Math.min(total, Math.floor((BG_MAX_SECONDS - lead - clip) / (spacing / 1000)) + 1);
  count = Math.max(1, count);
  const seconds = lead + ((count - 1) * spacing) / 1000 + clip + 0.05;
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * BG_RATE), BG_RATE);
  const gain = ctx.createGain();
  gain.gain.value = Math.max(0, Math.min(6, (settings.volume ?? 200) / 100));
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20;
  limiter.attack.value = 0.001; limiter.release.value = 0.08;
  gain.connect(limiter).connect(ctx.destination);
  for (let i = 0; i < count; i++) {
    const src = ctx.createBufferSource();
    src.buffer = saleBuffer;
    src.connect(gain);
    src.start(lead + (i * spacing) / 1000);
  }
  const rendered = await ctx.startRendering();
  return { blob: encodeWav(rendered.getChannelData(0), BG_RATE), loop: count < total };
}

async function startBackgroundSound(job, opts) {
  if (!settings.sound || !settings.backgroundTrack) return;
  try {
    const track = await buildBackgroundTrack(opts);
    if (!track) return;
    if (bgUrl) URL.revokeObjectURL(bgUrl);
    bgUrl = URL.createObjectURL(track.blob);
    bgJobId = job.id;
    bgAudio.loop = track.loop;
    bgAudio.src = bgUrl;
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.metadata = new MediaMetadata({ title: 'Som de venda', artist: 'Cakto' }); } catch { /* opcional */ }
    }
    await bgAudio.play();
  } catch (e) {
    bgJobId = null;
    showRunError(`O som em segundo plano não pôde tocar: ${e.message}`);
  }
}

function stopBackgroundSound() {
  // Libera o áudio por completo: assim o iPhone remove o player da tela bloqueada.
  bgJobId = null;
  try {
    bgAudio.pause();
    bgAudio.loop = false;
    bgAudio.removeAttribute('src');
    bgAudio.load();
  } catch { /* nada */ }
  if (bgUrl) { URL.revokeObjectURL(bgUrl); bgUrl = null; }
  if ('mediaSession' in navigator) {
    try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch { /* opcional */ }
  }
}

// Quando a faixa termina sozinha, o player some logo em seguida.
bgAudio.addEventListener('ended', () => { if (!bgAudio.loop) stopBackgroundSound(); });

let master = null;

// Cadeia de saída: ganho (até 600%) seguido de um limitador, que deixa o som bem mais alto sem estourar.
function outputNode() {
  if (!master) {
    const gain = audioCtx.createGain();
    const limiter = audioCtx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.08;
    gain.connect(limiter).connect(audioCtx.destination);
    master = gain;
  }
  master.gain.value = Math.max(0, Math.min(6, (settings.volume ?? 200) / 100));
  return master;
}

function unlockAudio() {
  // iPhone e Android só liberam áudio depois de um toque do usuário.
  try {
    // Safari 16.4+: toca como mídia (volume de mídia, mesmo com a chave de silencioso ligada).
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    loadSaleSound();
  } catch { audioCtx = null; }
}

function bell(t, freq, volume) {
  // Sino metálico curto: fundamental + parciais inarmônicas com decaimento rápido.
  const out = audioCtx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(volume, t + 0.004);
  out.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
  out.connect(outputNode());
  for (const [ratio, amp] of [[1, 1], [2.32, 0.45], [4.25, 0.22], [6.8, 0.1]]) {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * ratio, t);
    g.gain.value = amp;
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.6);
  }
}

// Som de venda enviado pelo usuário (public/sounds/venda.mp3). Se não carregar, usa o sino sintetizado.
let saleBuffer = null;
let saleBufferLoading = null;
function loadSaleSound() {
  if (saleBuffer || saleBufferLoading || !audioCtx) return saleBufferLoading;
  saleBufferLoading = fetch('/sounds/venda.mp3')
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((data) => new Promise((resolve, reject) => audioCtx.decodeAudioData(data, resolve, reject)))
    .then((buf) => { saleBuffer = buf; })
    .catch(() => { saleBufferLoading = null; });
  return saleBufferLoading;
}

function playSaleSound(force = false, allowHidden = false) {
  // allowHidden: som disparado pela chegada de uma notificação; toca enquanto o iPhone mantiver o app vivo.
  if (!force && (!settings.sound || (document.hidden && !allowHidden))) return;
  const now = performance.now();
  if (!force && now - lastSoundAt < 150) return; // em intervalos de milissegundos, não vira um zumbido
  lastSoundAt = now;
  unlockAudio();
  if (!audioCtx) return;
  loadSaleSound();
  const t = audioCtx.currentTime + 0.005;
  if (saleBuffer) {
    const src = audioCtx.createBufferSource();
    src.buffer = saleBuffer;
    src.connect(outputNode());
    src.start(t);
    return;
  }
  bell(t, 1567.98, 0.28);
  bell(t + 0.12, 2093.0, 0.32);
}

$('volume').addEventListener('input', () => {
  $('volumeLabel').textContent = `${$('volume').value}%`;
});
$('volume').addEventListener('change', async () => { unlockAudio(); await loadSaleSound(); playSaleSound(true); });

$('soundTestBtn').addEventListener('click', async () => { unlockAudio(); await loadSaleSound(); playSaleSound(true); });
document.addEventListener('pointerdown', unlockAudio, { once: true });

// ---------- notificação dentro da página (toast) ----------
const toastsEl = $('toasts');
let lastToastAt = 0;
function showToast(amountCents) {
  const now = Date.now();
  // Em velocidade alta, atualiza o último toast em vez de empilhar centenas.
  if (now - lastToastAt < 400 && toastsEl.lastElementChild && !toastsEl.lastElementChild.classList.contains('out')) {
    toastsEl.lastElementChild.querySelector('.notif-body').textContent = notificationBody(amountCents);
    return;
  }
  lastToastAt = now;
  const node = $('notifTpl').content.firstElementChild.cloneNode(true);
  const img = node.querySelector('img');
  img.src = NOTIFICATION.icon;
  img.dataset.fallback = NOTIFICATION.fallbackIcon;
  fallbackImages(node);
  node.querySelector('.notif-title').textContent = NOTIFICATION.title;
  node.querySelector('.notif-body').textContent = notificationBody(amountCents);
  toastsEl.append(node);
  while (toastsEl.children.length > 2) toastsEl.firstElementChild.remove();
  setTimeout(() => { node.classList.add('out'); node.addEventListener('animationend', () => node.remove(), { once: true }); setTimeout(() => node.remove(), 400); }, 3000);
}

// ---------- motor local (prévia e aparelho): um único setTimeout ----------
function previewStepMs() {
  const sp = effectiveSpeed();
  return Number.isFinite(sp) ? run.intervalMs / sp : 0;
}

function scheduleLocal() {
  clearTimeout(mainTimer);
  mainTimer = null;
  if (run.status !== 'running' || run.mode === 'push') return;
  const delay = Math.max(run.mode === 'preview' ? 16 : 0, run.nextAt - Date.now());
  mainTimer = setTimeout(localTick, delay);
}

function nextAmount() {
  const amounts = run.amounts?.length ? run.amounts : [run.amountCents];
  const r = pickAmount(amounts, run.lastAmount ?? null, run.repeat || 0);
  run.lastAmount = r.amount;
  run.repeat = r.repeat;
  return r.amount;
}

async function localTick() {
  mainTimer = null;
  if (run.status !== 'running') return;
  const now = Date.now();
  if (run.mode === 'preview') {
    const step = previewStepMs();
    const remaining = run.total - run.sent;
    // Processa em lote tudo que venceu (intervalos curtos ou velocidade alta) sem criar timers extras.
    let due = step === 0 ? MAX_BATCH_PER_TICK : Math.floor((now - run.nextAt) / step) + 1;
    due = Math.max(1, Math.min(due, remaining, MAX_BATCH_PER_TICK));
    const first = run.sent + 1;
    const picks = [];
    for (let i = 0; i < due; i++) picks.push(nextAmount());
    run.sent += due;
    const entries = [];
    const showFrom = Math.max(first, run.sent - 4);
    if (showFrom > first) {
      entries.push({ key: `p-${run.startedAt}-sum-${first}`, summary: `+${fmtInt(showFrom - first)} notificações simuladas em lote`, at: now - 1 });
    }
    for (let seq = showFrom; seq <= run.sent; seq++) {
      entries.push({ key: `p-${run.startedAt}-${seq}`, seq, amountCents: picks[seq - first], mode: 'preview', at: now + (seq - showFrom) / 1000 });
    }
    addHistory(entries);
    showToast(picks[picks.length - 1]);
    playSaleSound();
    run.nextAt = step === 0 ? now : run.nextAt + due * step;
    if (run.nextAt < now - step * 5) run.nextAt = now + step; // evita acumular atraso se a aba ficou em segundo plano
  } else {
    // Aparelho: uma notificação por vez, sem rajadas de recuperação.
    const amount = nextAmount();
    try {
      await showSystemNotification(amount, `local-${run.startedAt}-${run.sent + 1}`);
    } catch (e) {
      return failRun(e.message);
    }
    if (run.status !== 'running') return; // pausado/cancelado durante o envio
    run.sent += 1;
    addHistory([{ key: `d-${run.startedAt}-${run.sent}`, seq: run.sent, amountCents: amount, mode: 'device', at: now }]);
    playSaleSound();
    run.nextAt = Date.now() + run.intervalMs;
  }
  if (run.sent >= run.total) {
    run.status = 'done';
    run.nextAt = null;
  }
  saveRun();
  render();
  scheduleLocal();
}

async function showSystemNotification(amountCents, tag) {
  if (!notifSupported) throw new Error('Este navegador não suporta notificações.');
  if (Notification.permission !== 'granted') throw new Error('Permissão de notificações não concedida. Toque em "Ativar notificações".');
  const reg = swReg || await navigator.serviceWorker.ready;
  await reg.showNotification(NOTIFICATION.title, {
    body: notificationBody(amountCents),
    icon: NOTIFICATION.icon,
    badge: NOTIFICATION.badge,
    tag,
    timestamp: Date.now(),
    data: { url: '/' },
    silent: false,
  });
}

function saveRun(force = false) {
  const now = Date.now();
  if (!force && run.mode === 'preview' && run.status === 'running' && now - lastRunSave < 1000) return;
  lastRunSave = now;
  storage.set(KEYS.run, run);
}

function failRun(message) {
  run.status = 'failed';
  run.error = message;
  run.nextAt = null;
  clearTimeout(mainTimer);
  saveRun(true);
  render();
}

// ---------- ações ----------
async function start() {
  if (settings.mode === 'push' && settings.sound && settings.backgroundTrack) unlockBackgroundAudio();
  unlockAudio();
  await Promise.race([loadSaleSound(), new Promise((r) => setTimeout(r, 1500))]); // garante o som certo já na 1ª
  settings = readForm();
  const v = currentValidation();
  if (!v.ok) { showErrors(v.errors); return; }
  const { mode, total, intervalMs, amountCents, amounts } = v.value;
  $('runError').hidden = true;

  if (mode === 'device' && Notification?.permission !== 'granted') {
    return showRunError('Ative as notificações antes de usar o modo Aparelho.');
  }
  if (mode === 'push') {
    if (!serverConfig.pushEnabled) return showRunError('O Web Push não está configurado no servidor.');
    if (Notification?.permission !== 'granted') return showRunError('Toque em "Ativar notificações" e permita para usar o Web Push.');
    setBusy(true);
    const body = { total, intervalValue: settings.intervalValue, intervalUnit: settings.intervalUnit, amountCents, ...(amounts.length > 1 ? { amountsCents: amounts } : {}), ...(settings.instant ? { instant: true } : {}) };
    try {
      if (!(await ensurePushRegistration())) throw new Error(`Não foi possível registrar este aparelho no servidor: ${lastRegisterError || 'tente novamente em instantes.'}`);
      let job;
      try {
        ({ job } = await api('/api/jobs', { method: 'POST', body }));
      } catch (e) {
        // Registro perdido no servidor: registra de novo automaticamente e tenta mais uma vez.
        if (e.status !== 401 && e.status !== 410) throw e;
        storage.del(KEYS.token);
        if (!(await ensurePushRegistration())) throw e;
        ({ job } = await api('/api/jobs', { method: 'POST', body }));
      }
      applyServerJob(job);
      startPolling();
      startBackgroundSound(job, { total, intervalMs, instant: settings.instant });
    } catch (e) {
      showRunError(e.details ? Object.values(e.details).join(' ') : e.message);
      refreshPermissionUI();
    } finally {
      setBusy(false);
    }
    return;
  }

  run = { ...idleRun(), mode, status: 'running', total, intervalMs, amountCents, amounts, lastAmount: null, repeat: 0, startedAt: Date.now() };
  run.nextAt = Date.now(); // a primeira sai imediatamente
  saveRun(true);
  render();
  scheduleLocal();
}

async function pause() {
  if (run.mode === 'push') { if (bgJobId) bgAudio.pause(); return serverAction('pause'); }
  run.status = 'paused';
  run.remainingMs = Math.max(0, run.nextAt - Date.now());
  run.nextAt = null;
  clearTimeout(mainTimer);
  saveRun(true);
  render();
}

async function resume() {
  if (run.mode === 'push') { if (bgJobId) bgAudio.play().catch(() => {}); return serverAction('resume'); }
  if (run.mode === 'device' && Notification?.permission !== 'granted') return showRunError('A permissão de notificações foi removida. Ative novamente.');
  run.status = 'running';
  run.nextAt = Date.now() + (run.remainingMs ?? 0);
  run.remainingMs = null;
  saveRun(true);
  render();
  scheduleLocal();
}

async function cancel() {
  if (run.mode === 'push') { stopBackgroundSound(); return serverAction('cancel'); }
  run.status = 'cancelled';
  run.nextAt = null;
  clearTimeout(mainTimer);
  saveRun(true);
  render();
}

async function serverAction(action) {
  setBusy(true);
  try {
    const { job } = await api(`/api/jobs/${encodeURIComponent(run.jobId)}/${action}`, { method: 'POST', body: {} });
    applyServerJob(job);
  } catch (e) {
    showRunError(e.message);
    pollServer();
  } finally {
    setBusy(false);
  }
}

function showRunError(msg) {
  const box = $('runError');
  box.textContent = msg;
  box.hidden = false;
}

let busy = false;
function setBusy(b) { busy = b; renderControls(); }

$('startBtn').addEventListener('click', start);
$('pauseBtn').addEventListener('click', pause);
$('resumeBtn').addEventListener('click', resume);
$('cancelBtn').addEventListener('click', () => {
  if (run.total - run.sent > 1 && !confirm(`Cancelar os ${fmtInt(run.total - run.sent)} envios pendentes?`)) return;
  cancel();
});

// ---------- modo Web Push: estado vem do servidor ----------
function applyServerJob(job) {
  if (!job) return;
  run = {
    mode: 'push', jobId: job.id, status: job.status, total: job.total, sent: job.sent,
    intervalMs: job.intervalMs, amountCents: job.amountCents, amounts: job.amountsCents,
    nextAt: job.nextAt ? job.nextAt - serverOffset : null,
    remainingMs: job.remainingMs, error: job.status === 'failed' ? job.lastError : null,
    warning: job.status === 'running' && job.lastError ? job.lastError : null,
    startedAt: job.createdAt,
  };
  if (job.events?.length) {
    addHistory(job.events.map((e) => ({ key: `s-${job.id}-${e.seq}`, seq: e.seq, amountCents: e.amountCents, mode: 'push', at: e.sentAt - serverOffset })));
  }
  saveRun(true);
  render();
  if (!['running', 'paused'].includes(job.status)) {
    stopPolling();
    // Terminou: para a faixa logo depois do último som.
    if (bgJobId === job.id) setTimeout(() => { if (bgJobId === job.id) stopBackgroundSound(); }, 1500);
  }
}

async function pollServer() {
  if (!storage.get(KEYS.token, null)) return;
  try {
    const { job } = await api('/api/jobs/current?history=30');
    if (job) applyServerJob(job);
  } catch (e) {
    if (e.status === 401) { storage.del(KEYS.token); stopPolling(); ensurePushRegistration(); }
    // falhas de rede: tenta de novo no próximo ciclo
  }
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(() => { if (!document.hidden) pollServer(); }, POLL_MS);
}
function stopPolling() { clearInterval(pollTimer); pollTimer = null; }

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && run.mode === 'push' && ['running', 'paused'].includes(run.status)) pollServer();
});

// ---------- renderização ----------
const STATUS_TEXT = {
  idle: 'Pronto para iniciar.',
  running: 'Enviando…',
  paused: 'Pausado.',
  done: 'Concluído.',
  cancelled: 'Cancelado. Os envios pendentes foram descartados.',
  failed: 'Falhou.',
};

function render() {
  const total = run.total || 0;
  $('sentCount').textContent = fmtInt(run.sent);
  $('remainingCount').textContent = fmtInt(Math.max(0, total - run.sent));
  const pct = total ? Math.round((run.sent / total) * 1000) / 10 : 0;
  $('progressBar').style.width = `${pct}%`;
  $('progress').setAttribute('aria-valuenow', String(pct));
  const modeName = ({ preview: 'prévia', device: 'aparelho', push: 'Web Push' })[run.mode];
  let text = STATUS_TEXT[run.status] + (modeName && run.status !== 'idle' ? ` (${modeName})` : '');
  if (run.status === 'running' && run.warning) text += ` ${run.warning}`;
  $('runStatus').textContent = text;
  $('runDot').className = `dot ${({ running: 'run', paused: 'warn', done: 'ok', failed: 'err', cancelled: '' })[run.status] || ''}`;
  if (run.status === 'failed' && run.error) showRunError(run.error);
  renderCountdown();
  renderControls();
  renderUiTimer();
}

function renderCountdown() {
  let label = '--:--';
  if (run.status === 'running' && run.nextAt != null) {
    const ms = run.nextAt - Date.now();
    if (run.mode === 'preview' && previewStepMs() < 1000) label = 'agora';
    else label = ms <= 0 ? (run.mode === 'push' ? 'enviando' : 'agora') : formatDuration(ms);
  } else if (run.status === 'paused') {
    label = 'pausado';
  }
  $('nextIn').textContent = label;
}

function renderUiTimer() {
  const need = run.status === 'running';
  if (need && !uiTimer) uiTimer = setInterval(renderCountdown, 250);
  if (!need && uiTimer) { clearInterval(uiTimer); uiTimer = null; }
}

function renderControls() {
  const active = run.status === 'running' || run.status === 'paused';
  $('startBtn').hidden = active;
  $('pauseBtn').hidden = run.status !== 'running';
  $('resumeBtn').hidden = run.status !== 'paused';
  $('cancelBtn').hidden = !active;
  $('startBtn').disabled = busy || !currentValidation().ok || (settings.mode === 'push' && !serverConfig.pushEnabled);
  for (const id of ['pauseBtn', 'resumeBtn', 'cancelBtn']) $(id).disabled = busy;
  setFormDisabled(active);
  document.querySelectorAll('#varyList button, #addAmountBtn').forEach((b) => { if (active) b.disabled = true; });
  if (!active && !$('vary').disabled) { renderVaryControlsState(); }
}

function renderVaryControlsState() {
  const n = document.querySelectorAll('.vary-amount').length;
  document.querySelectorAll('#varyList .remove').forEach((b) => { b.disabled = n <= VARIATION.min; });
  $('addAmountBtn').disabled = n >= VARIATION.max;
}

// ---------- permissão, service worker e inscrição de push ----------
function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function saveTokenForSW(token) {
  // O service worker não acessa localStorage; guardamos o token no Cache API para renovar a inscrição.
  try {
    const cache = await caches.open('simulador-meta');
    if (token) await cache.put('/__meta/token', new Response(JSON.stringify({ token, apiBase: API, vapid: serverConfig.vapidPublicKey })));
    else await cache.delete('/__meta/token');
  } catch { /* opcional */ }
}

async function registerPush() {
  const reg = swReg || await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  const key = urlBase64ToUint8Array(serverConfig.vapidPublicKey);
  if (sub) {
    // Se a chave do servidor mudou, a inscrição antiga não serve mais.
    const current = sub.options?.applicationServerKey;
    if (current && new Uint8Array(current).toString() !== key.toString()) { await sub.unsubscribe(); sub = null; }
  }
  if (!sub) {
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('O serviço de push do navegador não respondeu. Tente novamente mais tarde.')), 20000));
    try {
      sub = await Promise.race([reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }), timeout]);
    } catch (e) {
      if (e.name === 'NotAllowedError') throw new Error('o navegador recusou a inscrição (janela anônima ou bloqueio do navegador).');
      if (e.name === 'AbortError') throw new Error('o serviço de push do navegador está indisponível.');
      throw e;
    }
  }
  const { token } = await api('/api/subscriptions', { method: 'POST', body: { subscription: sub.toJSON() }, auth: false });
  storage.set(KEYS.token, token);
  await saveTokenForSW(token);
}

// Se a permissão já foi dada mas o servidor não reconhece o aparelho (token ausente ou inválido),
// registra de novo sem pedir nada ao usuário.
let registering = null;
let lastRegisterError = '';
async function ensurePushRegistration() {
  if (storage.get(KEYS.token, null)) return true;
  if (!pushSupported || !serverConfig.pushEnabled || Notification.permission !== 'granted') return false;
  // Uma tentativa por vez, mesmo que várias partes do app peçam ao mesmo tempo.
  registering ||= (async () => {
    try {
      await registerPush();
      lastRegisterError = '';
      return true;
    } catch (e) {
      lastRegisterError = e.message;
      return false;
    } finally {
      registering = null;
      refreshPermissionUI();
      if (lastRegisterError) setPermHint(`Não foi possível registrar o aparelho no servidor: ${lastRegisterError}`);
    }
  })();
  return registering;
}

async function enableNotifications() {
  if (!notifSupported) return;
  $('enableBtn').disabled = true;
  try {
    // A permissão só é pedida aqui, a partir do clique do usuário.
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { refreshPermissionUI(); return; }
    if (pushSupported && serverConfig.pushEnabled) {
      try {
        await registerPush();
        if (!(run.status === 'running' || run.status === 'paused')) {
          // Com o aparelho registrado, o modo que entrega fora do site passa a ser o padrão.
          form.querySelector('input[name="mode"][value="push"]').checked = true;
          onFormChange();
        }
        setPermHint('Pronto. Escolhido o modo Web Push: as notificações chegam mesmo com o site fechado.');
      } catch (e) { setPermHint(`Notificações locais ativas, mas o registro no servidor falhou: ${e.message}`); }
    }
  } finally {
    $('enableBtn').disabled = false;
    refreshPermissionUI(true);
  }
}

async function disableNotifications() {
  try {
    if (storage.get(KEYS.token, null)) await api('/api/subscriptions', { method: 'DELETE' }).catch(() => {});
    const sub = await swReg?.pushManager.getSubscription();
    await sub?.unsubscribe();
  } finally {
    storage.del(KEYS.token);
    await saveTokenForSW(null);
    if (run.mode === 'push' && ['running', 'paused'].includes(run.status)) { run.status = 'cancelled'; saveRun(true); render(); stopPolling(); }
    refreshPermissionUI();
  }
}

async function sendTest() {
  $('testBtn').disabled = true;
  const amountCents = (settings.vary ? settings.amountsCents.find((c) => c > 0) : digitsToCents(amountInput.value)) || 29700;
  try {
    if (storage.get(KEYS.token, null) && serverConfig.pushEnabled) {
      await api('/api/test', { method: 'POST', body: { amountCents } });
      setPermHint('Teste enviado pelo servidor. Pode levar alguns segundos para aparecer.');
    } else {
      await showSystemNotification(amountCents, `teste-${Date.now()}`);
      playSaleSound();
    }
    addHistory([{ key: `t-${Date.now()}`, seq: 0, amountCents, mode: 'test', at: Date.now() }]);
  } catch (e) {
    setPermHint(`Falha no teste: ${e.message}`);
    if (e.status === 401 || e.status === 410) { storage.del(KEYS.token); ensurePushRegistration(); }
  } finally {
    setTimeout(() => { $('testBtn').disabled = Notification?.permission !== 'granted'; }, 2500);
  }
}

function setPermHint(text) { $('permHint').textContent = text; }

function refreshPermissionUI(keepHint = false) {
  const dot = $('permDot');
  const status = $('permStatus');
  const enable = $('enableBtn');
  const test = $('testBtn');
  const disable = $('disableBtn');
  let hint = '';
  if (!notifSupported) {
    status.textContent = 'Este navegador não suporta notificações.';
    dot.className = 'dot err';
    hint = isIOS && !isStandalone
      ? 'No iPhone/iPad: toque em Compartilhar → "Adicionar à Tela de Início" e abra o app por lá (iOS 16.4 ou superior).'
      : 'Use a Prévia no site, ou um navegador como Chrome, Edge, Firefox ou Safari atualizado.';
    enable.hidden = true; test.hidden = true; disable.hidden = true;
  } else {
    const perm = Notification.permission;
    const token = storage.get(KEYS.token, null);
    enable.hidden = perm === 'granted' && (token || !serverConfig.pushEnabled || !pushSupported);
    enable.textContent = perm === 'granted' ? 'Registrar para Web Push' : 'Ativar notificações';
    test.hidden = false;
    test.disabled = perm !== 'granted';
    disable.hidden = !token;
    if (perm === 'granted') {
      dot.className = 'dot ok';
      status.textContent = token ? 'Ativadas (aparelho e Web Push).' : 'Ativadas neste aparelho.';
      if (!token && serverConfig.pushEnabled && pushSupported) hint = 'Registre o aparelho para receber Web Push com o site fechado.';
      if (!serverConfig.pushEnabled) hint = 'Servidor de Web Push indisponível: só o modo com site aberto funciona.';
    } else if (perm === 'denied') {
      dot.className = 'dot err';
      status.textContent = 'Bloqueadas.';
      hint = 'Você bloqueou as notificações. Libere nas configurações do navegador (ícone de cadeado ao lado do endereço) e recarregue a página.';
      enable.hidden = true;
    } else {
      dot.className = 'dot';
      status.textContent = 'Desativadas.';
      hint = 'A permissão só será solicitada quando você tocar em "Ativar notificações".';
    }
  }
  if (!keepHint || !$('permHint').textContent) setPermHint(hint);
  renderControls();
}

$('enableBtn').addEventListener('click', enableNotifications);
$('disableBtn').addEventListener('click', disableNotifications);
$('testBtn').addEventListener('click', sendTest);

// Mensagens do service worker (push recebido com a página aberta).
navigator.serviceWorker?.addEventListener('message', (e) => {
  const d = e.data;
  if (d?.type !== 'push-received') return;
  // Toca no instante em que a notificação chega (sincronizado), sem player na tela bloqueada.
  // Com a faixa de fundo ligada, o som já sai por ela.
  if (!bgJobId) playSaleSound(false, true);
  if (d.data?.jobId && d.data.jobId !== 'teste') {
    addHistory([{ key: `s-${d.data.jobId}-${d.data.seq}`, seq: d.data.seq, amountCents: d.data.amountCents, mode: 'push', at: Date.now() }]);
    if (run.mode === 'push' && run.jobId === d.data.jobId) pollServer();
  }
});

// Instalação da PWA
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstall = e;
  $('installBtn').hidden = false;
});
$('installBtn').addEventListener('click', async () => {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  await deferredInstall.userChoice.catch(() => {});
  deferredInstall = null;
  $('installBtn').hidden = true;
});

// ---------- inicialização ----------
async function loadServerConfig() {
  try {
    const cfg = await api('/api/config', { auth: false });
    serverConfig = cfg;
  } catch {
    serverConfig = { pushEnabled: false, vapidPublicKey: null, limits: { minIntervalSec: { ...MODE_MIN_INTERVAL_SEC } } };
  }
}

function restoreRun() {
  const saved = storage.get(KEYS.run, null);
  if (!saved || !saved.status) return;
  run = { ...idleRun(), ...saved };
  if (run.mode === 'push' && !storage.get(KEYS.token, null)) { run = idleRun(); return; }
  if (run.mode !== 'push' && run.status === 'running') {
    // O navegador não executa nada com a página fechada: o envio local volta pausado.
    run.status = 'paused';
    run.remainingMs = 0;
    run.nextAt = null;
    showRunError('A página foi fechada ou recarregada e o envio local foi pausado. Toque em Continuar para retomar.');
  }
}

async function init() {
  fallbackImages();
  $('iosCard').hidden = !(isIOS && !isStandalone);
  writeForm(settings);
  settings = readForm();
  restoreRun();
  savePrefsForSW();
  renderHistory();
  render();

  if ('serviceWorker' in navigator) {
    try {
      swReg = await navigator.serviceWorker.register('/sw.js');
    } catch (e) {
      console.warn('Service worker não registrado:', e);
    }
  }
  await loadServerConfig();
  renderSettings();
  refreshPermissionUI();

  const token = storage.get(KEYS.token, null);
  if (token && serverConfig.pushEnabled) {
    // Garante que o endpoint salvo no servidor continua válido (pode ter mudado).
    try {
      const sub = await swReg?.pushManager.getSubscription();
      if (sub) await api('/api/subscriptions/renew', { method: 'POST', body: { subscription: sub.toJSON() } });
      else storage.del(KEYS.token);
      await saveTokenForSW(storage.get(KEYS.token, null));
    } catch (e) {
      if (e.status === 401) storage.del(KEYS.token);
    }
    refreshPermissionUI();
  }
  // Permissão concedida mas sem registro válido no servidor: corrige sozinho.
  if (serverConfig.pushEnabled && !storage.get(KEYS.token, null)) await ensurePushRegistration();
  if (serverConfig.pushEnabled) {
    if (storage.get(KEYS.token, null)) {
      await pollServer();
      if (run.mode === 'push' && ['running', 'paused'].includes(run.status)) startPolling();
    }
  }
}

init();
