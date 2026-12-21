const { onSchedule } = require('firebase-functions/v2/scheduler');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { currentWeek, finalizeWeek } = require('./rewards');
initializeApp();
// 月曜00:05に前週を確定。毎日再実行して、一時障害や未確定の週にも追いつく。
exports.finalizeWeeklyRewards = onSchedule({ schedule: '5 0 * * *', timeZone: 'Asia/Tokyo', region: 'asia-northeast1', retryCount: 3 }, async () => {
  const db = getFirestore();
  const weeks = await db.collectionGroup('weeks').where('weekKey', '<', currentWeek()).get();
  for (const week of weeks.docs) {
    if (!week.data().finalized) await finalizeWeek(db, week.ref);
  }
});
