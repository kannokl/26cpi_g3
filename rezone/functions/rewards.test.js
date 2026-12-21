const { test } = require('node:test');
const assert = require('node:assert/strict');
const { currentWeek, winners, finalizeWeek } = require('./rewards');
test('日本時間の月曜境界、年またぎ', () => {
  assert.equal(currentWeek(Date.parse('2027-01-03T14:59:59Z')), '2026-12-28');
  assert.equal(currentWeek(Date.parse('2027-01-03T15:00:00Z')), '2027-01-04');
});
test('同点1位、負の点、未参加', () => {
  assert.deepEqual(winners([{ uid: 'a', weeklyPoints: -2, weeklySessions: 1 }, { uid: 'b', weeklyPoints: -2, weeklySessions: 1 }, { uid: 'c', weeklyPoints: 0, weeklySessions: 0 }]), ['a', 'b']);
  assert.deepEqual(winners([]), []);
});
test('週次報酬は繰り返しても一度だけ、他メンバーは減点しない', async () => {
  let week = { weekKey: '2026-12-21', finalized: false }; let writes = 0;
  const ref = { collection: () => 'members' };
  const db = { runTransaction: async fn => fn({
    get: async r => r === ref ? { exists: true, data: () => week } : { docs: [
      { id: 'a', data: () => ({ weeklyPoints: 10, weeklySessions: 1 }) },
      { id: 'b', data: () => ({ weeklyPoints: 5, weeklySessions: 1 }) } ] },
    update: (r, v) => { assert.equal(r, ref); week = { ...week, ...v }; writes++; },
  }) };
  const now = Date.parse('2026-12-28T00:00:00+09:00');
  assert.equal(await finalizeWeek(db, ref, now), true);
  assert.equal(await finalizeWeek(db, ref, now), false);
  assert.equal(writes, 1); assert.deepEqual(week.winnerUids, ['a']); assert.equal(week.bonusPoints, 100);
});
