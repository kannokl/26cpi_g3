const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
// 純粋ロジックをコンパイルして実行。React Native 本体はロードしない。
const cache = new Map();
const memory = new Map();
const storage = { getItem: async key => memory.get(key) ?? null, setItem: async (key, value) => { memory.set(key, value); } };
function load(file) {
  const filename = path.resolve(__dirname, '../src', `${file}.ts`);
  if (cache.has(filename)) return cache.get(filename);
  const out = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const module = { exports: {} }; cache.set(filename, module.exports);
  const req = id => id === 'react-native' ? { Platform: { OS: 'ios' } } : id === '@react-native-async-storage/async-storage' ? storage : load(id.startsWith('@/') ? id.slice(2) : path.relative(path.resolve(__dirname, '../src'), path.resolve(path.dirname(filename), id)));
  new Function('require', 'module', 'exports', out)(req, module, module.exports);
  return module.exports;
}
const { sessionPoints, summarizeWeek } = load('logic/points');
const { weekKey } = load('logic/week');
const { focusReducer, initialFocusState } = load('logic/focusMachine');
const record = overrides => ({ id: '1', startedAt: 0, endedAt: Date.parse('2026-12-21T10:00:00+09:00'), plannedMinutes: 25, focusedSeconds: 1500, interruptions: 2, endReason: 'manual', ...overrides });
test('中断59/60/119/120秒の境界、負の点、緊急停止、旧データ', () => {
  assert.equal(sessionPoints(record({ pausedSeconds: 59 })), 25);
  assert.equal(sessionPoints(record({ pausedSeconds: 60 })), 23);
  assert.equal(sessionPoints(record({ pausedSeconds: 119 })), 23);
  assert.equal(sessionPoints(record({ pausedSeconds: 120 })), 21);
  assert.equal(sessionPoints(record({ focusedSeconds: 30, pausedSeconds: 60 })), -2);
  assert.equal(sessionPoints(record({ endReason: 'emergency', pausedSeconds: 600 })), 0);
  assert.equal(sessionPoints(record({})), 25);
});
test('日本時間月曜、年またぎ、終了した週への集計', () => {
  assert.equal(weekKey(Date.parse('2027-01-03T14:59:59Z')), '2026-12-28');
  assert.equal(weekKey(Date.parse('2027-01-03T15:00:00Z')), '2027-01-04');
  const result = summarizeWeek([record({}), record({ endReason: 'emergency' }), record({ endedAt: Date.parse('2026-12-20T12:00:00Z') })], '2026-12-21');
  assert.equal(result.weeklyPoints, 25); assert.equal(result.weeklyEmergencyStops, 1); assert.equal(result.weeklySessions, 2);
});
test('複数の中断を累計し、終了時の中断を一度だけ保存', () => {
  let state = initialFocusState;
  const send = (type, now, more = {}) => { state = focusReducer(state, { type, now, ...more }); };
  send('START', 0, { minutes: 25 }); send('FACE_DOWN', 1000); send('FACE_UP', 61000);
  send('APP_BACKGROUND', 62000); send('FACE_DOWN', 91000);
  send('FACE_UP', 151000); send('END', 181000, { reason: 'manual' });
  assert.equal(state.focusedSeconds, 120); assert.equal(state.pausedSeconds, 60); assert.equal(state.interruptions, 2);
  send('END', 201000, { reason: 'manual' }); assert.equal(state.pausedSeconds, 60);
});
test('自動達成・緊急・切断終了も中断時間を保存', () => {
  for (const reason of ['emergency', 'braceletLost']) {
    let s = focusReducer(initialFocusState, { type: 'START', now: 0, minutes: 1 });
    s = focusReducer(s, { type: 'FACE_DOWN', now: 1000 });
    s = focusReducer(s, { type: 'FACE_UP', now: 31000 });
    s = focusReducer(s, { type: 'END', now: 91000, reason });
    assert.equal(s.pausedSeconds, 60); assert.equal(s.endReason, reason);
  }
  let s = focusReducer(initialFocusState, { type: 'START', now: 0, minutes: 1 });
  s = focusReducer(s, { type: 'FACE_DOWN', now: 1000 }); s = focusReducer(s, { type: 'TICK', now: 61000 });
  assert.equal(s.endReason, 'completed'); assert.equal(s.pausedSeconds, 0);
});
test('モックは週次報酬とアイコンを再起動後も保持し、二重加算しない', async () => {
  const { MockGroupService } = load('services/mock/MockGroupService');
  const originalNow = Date.now;
  try {
    Date.now = () => Date.parse('2026-12-21T12:00:00+09:00');
    const first = new MockGroupService();
    const group = await first.createGroup('test', '自分');
    const report = { displayName: '自分', avatar: { kind: 'preset', value: 'cat' }, todayFocusMinutes: 100, todaySessions: 1,
      weekKey: '2026-12-21', weeklyPoints: 100, weeklyFocusSeconds: 6000, weeklyEmergencyStops: 2, weeklySessions: 3 };
    await first.reportToday(group.id, report);
    Date.now = () => Date.parse('2026-12-28T12:00:00+09:00');
    await first.reportToday(group.id, report);
    await first.reportToday(group.id, report);
    const reopened = new MockGroupService();
    const members = await new Promise(resolve => { const stop = reopened.subscribeMembers(group.id, m => { stop(); resolve(m); }, report.weekKey); });
    const me = members.find(m => m.isMe);
    assert.equal(me.bonusPoints, 100); assert.equal(me.weeklyPoints, 100);
    assert.equal(me.weeklyEmergencyStops, 2); assert.equal(me.avatar.value, 'cat');
    assert.equal(members.find(m => !m.isMe).bonusPoints, 0);
  } finally { Date.now = originalNow; }
});
