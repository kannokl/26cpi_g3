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
const { totalPausedSeconds, pauseAllowanceLeft } = load('logic/focusMachine');
const { FaceDownCalibrator, faceDownParams, FaceDownDetector } = load('logic/faceDownDetector');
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
test('中断ごとに5分へリセットし、減点用の累計は維持する', () => {
  let s = focusReducer(initialFocusState, { type: 'START', now: 0, minutes: 25 });
  s = focusReducer(s, { type: 'FACE_DOWN', now: 1000 });
  s = focusReducer(s, { type: 'FACE_UP', now: 61000 });
  s = focusReducer(s, { type: 'FACE_DOWN', now: 181000 }); // 中断120秒
  assert.equal(pauseAllowanceLeft(s, 181000, 300), 300);
  s = focusReducer(s, { type: 'FACE_UP', now: 241000 });
  assert.equal(totalPausedSeconds(s, 420000), 299);
  assert.equal(pauseAllowanceLeft(s, 420000, 300), 121);
  assert.equal(pauseAllowanceLeft(s, 540000, 300), 1);
  assert.equal(pauseAllowanceLeft(s, 541000, 300), 0);
  s = focusReducer(s, { type: 'FACE_DOWN', now: 542000 });
  assert.equal(s.pausedSeconds, 421);
  assert.equal(pauseAllowanceLeft(s, 542000, 300), 300);
  s = focusReducer(s, { type: 'FACE_UP', now: 543000 });
  assert.equal(pauseAllowanceLeft(s, 543000, 300), 300);
  // 重複した離脱通知でも同じ中断のタイマーはリセットしない。
  s = focusReducer(s, { type: 'APP_BACKGROUND', now: 600000 });
  assert.equal(pauseAllowanceLeft(s, 600000, 300), 243);
  s = focusReducer(s, { type: 'END', now: 603000, reason: 'manual' });
  assert.equal(s.pausedSeconds, 481); assert.equal(sessionPoints(record(s)), -14);
  assert.equal(totalPausedSeconds(s, 999999), 481);
});
test('伏せ設定：表向きの静止を保存せず、裏返して静止した値を採用', () => {
  for (const sign of [-1, 1]) {
    const c = new FaceDownCalibrator({ minAbsZ: 0.7, maxSpread: 0.08, holdMs: 2000, faceUpZ: sign });
    assert.equal(c.update(sign, 0), null); assert.equal(c.update(sign, 5000), null);
    assert.equal(c.progress(5000), 0);
    assert.equal(c.update(-sign, 6000), null);
    assert.equal(c.update(-sign, 8000), -sign);
  }
});
test('伏せ設定：揺れ、立てた端末、不正値では測定を確定しない', () => {
  const c = new FaceDownCalibrator({ minAbsZ: 0.7, maxSpread: 0.08, holdMs: 2000, faceUpZ: -1 });
  c.update(1, 0); c.update(0.8, 1500);
  assert.equal(c.update(0.8, 2500), null);
  c.update(0.3, 3000); assert.equal(c.progress(4000), 0);
  c.update(NaN, 5000); assert.equal(c.progress(6000), 0);
});
test('実測した符号・しきい値で1.5秒伏せると集中を開始する', () => {
  for (const z of [-1, 1]) {
    const p = faceDownParams(z, { downThreshold: 0.95, upThreshold: 0.3, defaultZSign: 1 });
    assert.ok(p.downThreshold > p.upThreshold);
    const d = new FaceDownDetector({ ...p, holdMs: 1500 });
    assert.equal(d.update(z * p.zSign, 0), null);
    assert.equal(d.update(z * p.zSign, 1500), 'faceDown');
    assert.equal(d.update(-z * p.zSign, 1600), null);
    assert.equal(d.update(-z * p.zSign, 3100), 'faceUp');
  }
});
test('伏せ判定は較正値にかかわらず z > 0.95。0.95以下は開始しない', () => {
  for (const calibratedZ of [null, -0.75, 0.8, -1, 1]) {
    const p = faceDownParams(calibratedZ, { downThreshold: 0.95, upThreshold: 0.3, defaultZSign: 1 });
    assert.equal(p.downThreshold, 0.95);
    const d = new FaceDownDetector({ ...p, holdMs: 1500 });
    for (const value of [0.9, 0.949, 0.95]) {
      assert.equal(d.update(value, 0), null); assert.equal(d.update(value, 2000), null);
    }
    assert.equal(d.update(0.951, 3000), null);
    assert.equal(d.update(0.951, 4500), 'faceDown');
  }
});
test('旧設定の移行でもアイコンと罰の設定を失わない', async () => {
  const { SettingsStore } = load('services/SettingsStore');
  memory.set('rezone.settings.v1', JSON.stringify({ displayName: 'test', avatar: { kind: 'preset', value: 'cat' }, penalties: { sound: true }, zSign: -1 }));
  const settings = new SettingsStore(); await settings.load();
  assert.equal(settings.get().calibratedZ, null); assert.equal(settings.get().avatar.value, 'cat');
  await settings.update({ calibratedZ: 0.95 });
  const reopened = new SettingsStore(); await reopened.load();
  assert.equal(reopened.get().calibratedZ, 0.95); assert.equal(reopened.get().penalties.sound, true);
  assert.equal(reopened.get().avatar.value, 'cat');
});
