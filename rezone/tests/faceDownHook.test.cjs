const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function fixture(initial = 'faceUp') {
  const effects = [], cache = new Map(), events = [];
  let sensor, onAppState;
  const state = { currentState: 'active', addEventListener: (_, fn) => { onAppState = fn; return { remove: () => { onAppState = null; } }; } };
  const mocks = {
    react: { useEffect: fn => effects.push(fn), useRef: v => ({ current: v }), useState: v => [typeof v === 'function' ? v() : v, () => {}] },
    'react-native': { Platform: { OS: 'ios' }, AppState: state },
    'expo-sensors': { Accelerometer: { isAvailableAsync: async () => true, setUpdateInterval: () => {},
      addListener: fn => { sensor = fn; return { remove: () => { sensor = null; } }; } } },
    '@/services/ServicesProvider': { useSettings: () => [{ calibratedZ: -1, zSign: -1 }] },
  };
  function load(id, parent = path.resolve(__dirname, '../src')) {
    if (mocks[id]) return mocks[id];
    const file = (id.startsWith('@/') ? path.resolve(__dirname, '../src', id.slice(2)) : path.resolve(parent, id)) + '.ts';
    if (cache.has(file)) return cache.get(file);
    const module = { exports: {} }; cache.set(file, module.exports);
    const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
    new Function('require', 'module', 'exports', output)(id => load(id, path.dirname(file)), module, module.exports);
    return module.exports;
  }
  load('@/hooks/useFaceDown').useFaceDown({ enabled: true, initial, onChange: v => events.push(v) });
  const cleanups = effects.map(fn => fn());
  return { events, sample: z => sensor({ z }), state: v => { state.currentState = v; onAppState(v); },
    cleanup: () => cleanups.forEach(fn => fn?.()) };
}
test('バックグラウンドで伏せても再開せず、復帰後の実測で再開する', async () => {
  const original = Date.now; let now = 0; Date.now = () => now;
  const f = fixture();
  try {
    await Promise.resolve();
    f.sample(-1); now = 1500; f.sample(-1);
    assert.deepEqual(f.events, ['faceDown']);
    f.state('background'); now = 2000; f.sample(-1); now = 5000; f.sample(-1);
    assert.equal(f.events.length, 1);
    f.state('active'); now = 6000; f.sample(-1); now = 7500; f.sample(-1);
    assert.deepEqual(f.events, ['faceDown', 'faceDown']);
  } finally { f.cleanup(); Date.now = original; }
});
test('ホームでは復帰後も一度表向きにするまで自動開始しない', async () => {
  const original = Date.now; let now = 0; Date.now = () => now;
  const f = fixture('faceDown');
  try {
    await Promise.resolve();
    f.sample(-1); now = 2000; f.sample(-1); assert.deepEqual(f.events, []);
    now = 3000; f.sample(1); now = 4500; f.sample(1);
    now = 5000; f.sample(-1); now = 6500; f.sample(-1);
    assert.deepEqual(f.events, ['faceUp', 'faceDown']);
  } finally { f.cleanup(); Date.now = original; }
});
