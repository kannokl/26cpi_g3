// クライアントと同じ月曜始まり・日本時間。1位は同点全員、未参加者は対象外。
function currentWeek(now = Date.now()) {
  const d = new Date(now + 9 * 3600000);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}
function winners(members) {
  const active = members.filter(m => m.weeklySessions > 0);
  const best = Math.max(...active.map(m => m.weeklyPoints));
  return active.filter(m => m.weeklyPoints === best).map(m => m.uid).sort();
}
async function finalizeWeek(db, ref, now = Date.now()) {
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data().finalized || snap.data().weekKey >= currentWeek(now)) return false;
    const members = await tx.get(ref.collection('members'));
    const winnerUids = winners(members.docs.map(d => ({ ...d.data(), uid: d.id })));
    // 週ごとの不変の加算台帳。持ち点を移動せず、次の週の順位にも加えない。
    tx.update(ref, { finalized: true, winnerUids, bonusPoints: 100, finalizedAt: new Date(now) });
    return true;
  });
}
module.exports = { currentWeek, winners, finalizeWeek };
