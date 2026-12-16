// node tools/check-game.cjs [path/to/vs-game.js] — trusted local game scripts only.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const filename = path.resolve(process.argv[2] || path.join(__dirname, '../assets/www/assets/vs-game.js'));
const noop = () => {};
const elements = new Map();
const listeners = new Map();
const storage = new Map();
let now = 0, seed = 12345;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;

// Preserve the actual rendered choices and their handlers across selector calls.
class Element {
  style = {};
  children = [];
  attrs = {};
  classList = { add: noop, remove: noop, toggle: noop };
  addEventListener(type, fn) { this['on' + type] = fn; }
  appendChild(child) { this.children.push(child); return child; }
  getAttribute(key) { return this.attrs[key] ?? null; }
  set innerHTML(html) {
    this.html = html;
    this.children = [];
    if (this.id !== 'modal-box') return;
    for (const [tag] of html.matchAll(/<[\w-]+\s+[^>]*>/g)) {
      const child = new Element();
      for (const [, key, value] of tag.matchAll(/([\w-]+)=["']([^"']*)["']/g)) child.attrs[key] = value;
      child.id = child.attrs.id; child.dataset = {mastery:child.attrs['data-mastery']};
      child.disabled = /\sdisabled\b/.test(tag);
      this.appendChild(child);
    }
  }
  get innerHTML() { return this.html || ''; }
  querySelectorAll(sel) {
    return this.children.filter(el => sel.startsWith('#') ? el.id === sel.slice(1) : el.getAttribute(sel.slice(1, -1)) !== null);
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  click() {
    assert(!this.disabled && typeof this.onclick === 'function', `Not clickable: ${this.id || JSON.stringify(this.attrs)}`);
    this.onclick({ target: this, stopPropagation: noop, preventDefault: noop });
  }
  getContext() {
    const gradient = () => ({ addColorStop: noop });
    return this.ctx ??= new Proxy({ canvas: this, createLinearGradient: gradient, createRadialGradient: gradient,
      measureText: text => ({ width: String(text).length * 8 }) }, { get: (obj, key) => obj[key] ?? noop });
  }
}
function byId(id) {
  if (!elements.has(id)) elements.set(id, Object.assign(new Element(), { id }));
  return elements.get(id);
}
const browser = {
  console, innerWidth: 800, innerHeight: 600, performance: { now: () => now },
  Math: Object.assign(Object.create(Math), { random }),
  document: { getElementById: byId, createElement: () => new Element() },
  addEventListener: (type, fn) => listeners.set(type, fn), requestAnimationFrame: noop,
  localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)) },
  Image: class { complete = false; },
  Audio: class extends Element { play() { return Promise.resolve(); } pause() {} load() {} }
};
browser.window = browser;
const context = vm.createContext(browser);
vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
// Drive the real functions directly: the browser animation loop catches frame errors.
const { startRun, updateRun, render2D, current } = vm.runInContext('({startRun, updateRun, render2D, current: () => RUN})', context);
startRun();
const run = current();
const box = byId('modal-box');
const overlay = byId('modal-ov');
const fps = 30;
let clicks = 0;
function checkFinite(value, key = 'RUN', seen = new WeakSet()) {
  if (typeof value === 'number' && !Number.isFinite(value)) assert.fail(`${key}=${value} at ${run.time}s`);
  if (!value || typeof value !== 'object' || seen.has(value)) return;
  seen.add(value);
  if (Object.prototype.toString.call(value) === '[object Set]') {
    for (const item of value) checkFinite(item, key, seen);
  } else {
    for (const k of Object.keys(value)) checkFinite(value[k], `${key}.${k}`, seen);
  }
}
function tick() {
  now += 1000 / fps;
  updateRun(1 / fps);
  checkFinite(run);
  assert(!run.over && run.hp > 0, `Run ended at ${run.time}s`);
}
function choose() {
  for (let i = 0; run.modalOpen; i++) {
    assert(i < 20 && run.paused && overlay.style.display !== 'none', `Stuck modal at ${run.time}s`);
    const selectors = ['[data-slot]', '[data-crystal-pick]', '[data-mastery]', '[data-replace]', '[data-pick]', '[data-relic]', '[data-awk]', '#evo-opt-upgrade', '#btn-chest-ok', '#btn-skip-move', '[data-replace]', '#btn-keep-awk'];
    const button = selectors.flatMap(s => box.querySelectorAll(s)).find(el => !el.disabled && el.onclick);
    assert(button, `Unhandled modal: ${box.innerHTML.slice(0, 300)}`);
    button.click();
    clicks++;
    checkFinite(run);
  }
  assert(!run.paused);
}
function testPause() {
  byId('btn-pause').click();
  assert(run.paused && overlay.style.display !== 'none');
  // Avoid copying circular owner references and stage callbacks.
  const snapshot = () => [run.time, run.hp, run.x, run.y, run.kills, run.xp, run.spawnAcc,
    run.moves.map(m => m.timer), run.enemies.map(e => [e.x, e.y, e.hp])];
  const frozen = snapshot();
  for (let i = 0; i < fps; i++) tick();
  assert.deepEqual(snapshot(), frozen, 'Battle state changed during pause');
  box.querySelector('#btn-resume').click();
  assert(!run.paused && overlay.style.display === 'none');
}
checkFinite(run);
choose();
const keys = ['KeyD', 'KeyS', 'KeyA', 'KeyW'];
for (let frame = 0; frame < Number(process.env.SIM_SECONDS || 61) * fps; frame++) {
  if (frame % fps === 0) {
    const side = (frame / fps) % keys.length;
    listeners.get('keyup')({ code: keys[(side + 3) % 4] });
    listeners.get('keydown')({ code: keys[side] });
  }
  if (frame === 10 * fps) testPause();
  const before = run.time;
  tick();
  assert(run.time > before, `Clock stalled at frame ${frame}`);
  render2D();
  choose();
}
assert(current() === run && run.time >= 60 && run.kills > 0, 'Expected one continuous minute of combat with kills');
assert(clicks > 0, 'No combat modal exercised');
console.log(`PASS ${filename}: ${run.time.toFixed(2)}s, level=${run.level}, kills=${run.kills}, hp=${run.hp}/${run.maxHp}, choices=${clicks}, pause/resume OK`);
