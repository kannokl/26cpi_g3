// FIRESTORE_EMULATOR_HOST と @firebase/rules-unit-testing を用意して単独で実行する。
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
test('週次集計・写真のアクセス境界と確定後の書込み禁止', async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-refocus', firestore: { rules: readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8') } });
  try {
    await env.clearFirestore();
    const avatar = { kind: 'preset', value: 'leaf' };
    await env.withSecurityRulesDisabled(async c => {
      const db = c.firestore();
      await db.doc('groups/GROUP1').set({ name: 'test' });
      await db.doc('groups/GROUP1/members/alice').set({ displayName: 'Alice', avatar });
      await db.doc('groups/GROUP1/members/bob').set({ displayName: 'Bob', avatar });
    });
    const alice = env.authenticatedContext('alice').firestore();
    const bob = env.authenticatedContext('bob').firestore();
    const outsider = env.authenticatedContext('outsider').firestore();
    const week = 'groups/GROUP1/weeks/2026-12-21';
    const stats = { displayName: 'Alice', avatar, weeklyPoints: -2, weeklyFocusSeconds: 30, weeklyEmergencyStops: 1, weeklySessions: 2 };
    const batch = alice.batch();
    batch.set(alice.doc(week), { weekKey: '2026-12-21', finalized: false });
    batch.set(alice.doc(`${week}/members/alice`), stats);
    await assertSucceeds(batch.commit());
    await assertSucceeds(bob.collection(`${week}/members`).get());
    await assertFails(outsider.collection(`${week}/members`).get());
    await assertFails(env.unauthenticatedContext().firestore().doc(`${week}/members/alice`).get());
    await assertFails(bob.doc(`${week}/members/alice`).set(stats));
    await assertFails(alice.doc(week).update({ finalized: true, bonusPoints: 100, winnerUids: ['alice'] }));
    await assertFails(alice.doc(`${week}/members/alice`).set({ ...stats, bonusPoints: 100 }));
    await assertSucceeds(alice.doc('groups/GROUP1/members/alice').update({ avatar: { kind: 'photo', value: 'data:image/jpeg;base64,YQ==' } }));
    await assertFails(alice.doc('groups/GROUP1/members/alice').update({ avatar: { kind: 'photo', value: 'file:///private/photo.jpg' } }));
    await env.withSecurityRulesDisabled(c => c.firestore().doc(week).update({ finalized: true }));
    await assertFails(alice.doc(`${week}/members/alice`).set(stats));
    // 実際のFirestoreトランザクションでも同時実行時の二重付与を検証する。
    const functionsRequire = require('node:module').createRequire(resolve(__dirname, '../functions/package.json'));
    const { initializeApp, deleteApp } = functionsRequire('firebase-admin/app');
    const { getFirestore } = functionsRequire('firebase-admin/firestore');
    const { finalizeWeek } = require('../functions/rewards');
    const app = initializeApp({ projectId: 'demo-refocus' }, 'reward-test');
    try {
      const admin = getFirestore(app);
      const ref = admin.doc('groups/GROUP1/weeks/2026-12-14');
      await ref.set({ weekKey: '2026-12-14', finalized: false });
      await ref.collection('members').doc('alice').set({ weeklyPoints: 30, weeklySessions: 1 });
      await ref.collection('members').doc('bob').set({ weeklyPoints: 10, weeklySessions: 1 });
      const results = await Promise.all([finalizeWeek(admin, ref), finalizeWeek(admin, ref)]);
      if (results.filter(Boolean).length !== 1) throw new Error('報酬の確定は1回だけであること');
      const data = (await ref.get()).data();
      if (data.bonusPoints !== 100 || data.winnerUids.join(',') !== 'alice') throw new Error('1位に100pt');
      if ((await ref.collection('members').doc('bob').get()).data().weeklyPoints !== 10) throw new Error('2位の減点禁止');
    } finally { await deleteApp(app); }
  } finally { await env.cleanup(); }
});
