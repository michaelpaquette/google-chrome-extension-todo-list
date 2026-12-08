(() => {
'use strict';

/* Pomodoro: focus / short break / long break, shared by every open tab.
   The running timer is stored as an end time, so it keeps going across
   new tabs and reloads; background.js shows a notification when it ends. */

const KEY = 'summit-pomodoro-v1';
const TASKS_KEY = 'momentum-todo-v1';
const MODES = {
  focus: {label: 'focus', done: 'focus session done — time for a break'},
  short: {label: 'short break', done: 'break over — back to focus'},
  long:  {label: 'long break', done: 'long break over — back to focus'},
};
const today = () => new Date().toDateString();
const DEFAULT = () => ({
  mode: 'focus', endAt: 0, left: 0, // running: endAt > 0; paused: left > 0; idle: both 0
  cycle: 0, day: today(), doneToday: 0,
  focus: 25, short: 5, long: 15, every: 4, auto: false, sound: true,
  task: '',
});
const read = () => { try { return Object.assign(DEFAULT(), JSON.parse(localStorage.getItem(KEY))); } catch (e) { return DEFAULT(); } };
let P = read();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} };

const $ = s => document.querySelector(s);
const ext = typeof chrome !== 'undefined' && chrome.alarms ? chrome : null;
const ALARM = 'summit-pomodoro:'; // + mode, so background.js can word the notification

const total = m => Math.max(1, Number(P[m]) || DEFAULT()[m]) * 60e3;
const running = () => P.endAt > 0;
const remaining = () => running() ? Math.max(0, P.endAt - Date.now()) : (P.left || total(P.mode));
const fmt = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function scheduleAlarm() {
  if (!ext) return;
  ext.alarms.clearAll(() => { if (running()) ext.alarms.create(ALARM + P.mode, {when: P.endAt}); });
}

/* ---------------- state changes ---------------- */
function rollDay() { if (P.day !== today()) { P.day = today(); P.doneToday = 0; P.cycle = 0; } }
function start() { P.endAt = Date.now() + remaining(); P.left = 0; commit(); }
function pause() { P.left = remaining(); P.endAt = 0; commit(); }
function reset() { P.endAt = 0; P.left = 0; commit(); }
function setMode(m) { P.mode = m; P.endAt = 0; P.left = 0; commit(); }
function nextMode(finished) {
  rollDay();
  if (P.mode === 'focus') {
    if (finished) { P.doneToday++; P.cycle++; }
    return P.cycle > 0 && P.cycle % Math.max(1, P.every) === 0 && finished ? 'long' : 'short';
  }
  if (P.mode === 'long') P.cycle = 0;
  return 'focus';
}
function advance(finished) {
  const was = P.mode;
  P.mode = nextMode(finished);
  P.left = 0;
  P.endAt = finished && P.auto ? Date.now() + total(P.mode) : 0;
  commit();
  if (finished) announce(was);
}
function commit() { save(); scheduleAlarm(); render(); }

/* ---------------- finishing ---------------- */
function chime() {
  if (!P.sound) return;
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    [[880, 0], [660, .28], [880, .56]].forEach(([f, t]) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, ac.currentTime + t);
      g.gain.linearRampToValueAtTime(.25, ac.currentTime + t + .02);
      g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t + .5);
      o.connect(g).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + .55);
    });
    setTimeout(() => ac.close(), 1500);
  } catch (e) {}
}
function announce(was) {
  // only the tab you are looking at makes noise; background.js handles the notification
  if (document.visibilityState === 'visible') chime();
  const t = $('#toast');
  if (t) { t.textContent = MODES[was].done; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 4000); }
}
function check() {
  if (running() && Date.now() >= P.endAt) {
    // another tab may have advanced already: re-read before acting
    const fresh = read();
    if (fresh.endAt !== P.endAt) { P = fresh; render(); return; }
    advance(true);
  }
}

/* ---------------- tasks to focus on ---------------- */
function activeTasks() {
  try {
    const d = JSON.parse(localStorage.getItem(TASKS_KEY)) || {};
    return (d.tasks || []).filter(t => t && !t.done && typeof t.text === 'string');
  } catch (e) { return []; }
}
const plain = s => s.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, '$1').split('\n')[0];
function renderTaskSelect() {
  const sel = $('#pomoTask'); const tasks = activeTasks();
  if (P.task && !tasks.some(t => t.id === P.task)) P.task = '';
  sel.replaceChildren(new Option('no task picked', ''));
  tasks.forEach(t => { const txt = plain(t.text); sel.append(new Option(txt.length > 60 ? txt.slice(0, 58) + '…' : txt, t.id)); });
  sel.value = P.task;
}

/* ---------------- rendering ---------------- */
const RING = 2 * Math.PI * 88;
const baseTitle = document.title;
function render() {
  rollDay();
  const ms = remaining(), on = running(), paused = !on && P.left > 0, live = on || paused;
  const time = fmt(ms);
  $('#pomoTime').textContent = time;
  $('#pomoMode').textContent = MODES[P.mode].label;
  $('#pomoArc').style.strokeDashoffset = (RING * (1 - ms / total(P.mode))).toFixed(1);
  $('#pomoGo').textContent = on ? 'pause' : paused ? 'resume' : 'start';
  document.querySelectorAll('#pomoModes button').forEach(b => b.classList.toggle('on', b.dataset.m === P.mode));
  const every = Math.max(1, P.every), inCycle = P.cycle % every || (P.cycle && P.mode === 'long' ? every : 0);
  $('#pomoDots').replaceChildren(...Array.from({length: every}, (_, i) => {
    const d = document.createElement('i'); if (i < inCycle) d.className = 'on'; return d;
  }));
  $('#pomoToday').textContent = `${P.doneToday} today`;

  const btn = $('#pomoBtn');
  btn.classList.toggle('live', live); btn.classList.toggle('brk', P.mode !== 'focus');
  $('#pomoBtnTime').textContent = live ? time : '';
  btn.title = live ? `${MODES[P.mode].label} · ${time}${paused ? ' (paused)' : ''} — pomodoro ( p )` : 'pomodoro timer ( p )';

  document.body.classList.toggle('pomo-live', live);
  document.body.classList.toggle('pomo-brk', P.mode !== 'focus');
  $('#pomoFloat').textContent = time;
  const tsk = activeTasks().find(t => t.id === P.task);
  $('#pomoFloatTask').textContent = P.mode === 'focus' && tsk ? plain(tsk.text) : MODES[P.mode].label;
  document.title = on ? `${time} · ${MODES[P.mode].label}` : baseTitle;

  for (const k of ['focus', 'short', 'long', 'every']) { const i = $(`#pomo_${k}`); if (document.activeElement !== i) i.value = P[k]; }
  $('#pomo_auto').checked = P.auto; $('#pomo_sound').checked = P.sound;
}

/* ---------------- popover ---------------- */
const pop = $('#pomoPop');
function setOpen(open) {
  pop.hidden = !open; $('#pomoBtn').classList.toggle('on', open);
  if (open) { renderTaskSelect(); render(); }
}
$('#pomoBtn').addEventListener('click', e => { e.stopPropagation(); setOpen(pop.hidden); });
document.addEventListener('mousedown', e => {
  if (!pop.hidden && !pop.contains(e.target) && !$('#pomoBtn').contains(e.target)) setOpen(false);
});
pop.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Escape') { setOpen(false); $('#pomoBtn').focus(); }
});
document.addEventListener('keydown', e => {
  const a = document.activeElement || {};
  if (e.key !== 'p' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) || a.isContentEditable || document.querySelector('.modal-bg.open')) return;
  e.preventDefault(); setOpen(pop.hidden);
});

$('#pomoGo').addEventListener('click', () => running() ? pause() : start());
$('#pomoReset').addEventListener('click', reset);
$('#pomoSkip').addEventListener('click', () => advance(false));
$('#pomoModes').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.m); });
$('#pomoTask').addEventListener('change', e => { P.task = e.target.value; save(); render(); });
$('#pomoTask').addEventListener('focus', renderTaskSelect);
for (const k of ['focus', 'short', 'long', 'every']) {
  $(`#pomo_${k}`).addEventListener('change', e => {
    const v = Math.round(Number(e.target.value));
    const max = k === 'every' ? 12 : 180;
    if (v >= 1 && v <= max) P[k] = v;
    save(); render();
  });
}
$('#pomo_auto').addEventListener('change', e => { P.auto = e.target.checked; save(); });
$('#pomo_sound').addEventListener('change', e => { P.sound = e.target.checked; save(); });

/* ---------------- sync & boot ---------------- */
window.addEventListener('storage', e => {
  if (e.key === KEY) { P = read(); render(); }
  else if (e.key === TASKS_KEY && !pop.hidden) renderTaskSelect();
});
check(); render();
setInterval(() => { check(); if (running() || !pop.hidden) render(); }, 1000);
})();
