# point ブランチ：高着担当の実装

## ポイントと週の仕様

- セッションごとに `floor(focusedSeconds / 60) - 2 * floor(pausedSeconds / 60)`。複数回の中断は合算し、端数は切り捨てる。減点後の値は負になり得る。
- `emergency` はその回全体が0pt。作業時間は実測した秒数をランキングに含め、緊急停止回数をバッジで共有する。
- 月曜00:00〜翌月曜00:00、日本時間。セッションは終了時刻の週に計上する。日報は共有しない。
- 終了した週の素点1位に100ptを追加。同点1位は全員対象。実施回数0のメンバーは報酬対象外。他人の点数は減らさない。
- 報酬はその週の台帳に永続保存し、過去週のポイント表示に加算する。翌週の順位には持ち越さない。作業時間順位は報酬対象ではない。
- 現在と過去の週を切り替え、ポイント／作業時間の2タブで閲覧できる。赤いバッジは選択した週の緊急停止回数（0回なら非表示）。

## Firebase の反映（未デプロイ）

アプリは今まで通り `.env` がなければモック。モックは端末内に保存し、次の起動・定期送信時に過去週を確定する。

Firebase側の報酬はクライアントから書けない。次の作業をFirebaseプロジェクトの管理者が行う。

1. `cd rezone/functions` → `npm ci`
2. `cd ..` → `firebase deploy --project <対象のプロジェクトID> --only firestore,functions:weekly-rewards`
3. Firebaseコンソールで `finalizeWeeklyRewards` と日本時間00:05のスケジュールを確認する。

定期処理にはCloud Functions／Cloud Schedulerを利用できる課金設定が必要。デプロイ後は月曜00:05に前週の順位を確定し、毎日再実行して未確定の週を処理する。処理を繰り返しても同じ週へ重複加算しない。確定済みの週はクライアントの遅延送信で上書きしない。未同期のまま確定時刻を過ぎた端末の記録は報酬計算に入らないため、検証時は週末までにアプリを開いて同期する。

週の合計は端末からの自己申告であり、改造クライアントによる得点の詐称を検出する仕組みは含まない。Firestoreルールでは他人の書込み、確定済み週の変更、クライアントによる100pt報酬の追加を拒否する。

## main との統合箇所

- `FocusSessionRecord.pausedSeconds` を互換性のため optional で追加。旧記録は0秒として計算。旧データから中断時間を推定しない。
- 菅原さんの作業を待たず、`focusMachine.ts` と `useFocusSession.ts` に累計中断時間の保存のみ追加。再開時と中断中の終了時に加算する。ペナルティ／伏せ設定の仕様は変更していない。
- `types.ts`／`interfaces.ts` に週次集計とアイコンを追加。`settings.tsx`／`SettingsStore.ts` にアイコン設定、`ui.tsx` に上部のアイコンを追加。
- CSV列は既存のまま。指示書にあるCSV形式の調整は、甲斐さんとの確認後に別途行う。
- 写真は端末の一時URIではなく縮小JPEGのデータとして保存・共有する。StorageやBLEの追加設定は不要。

## 確認

`npm run typecheck`、`npm run lint`、`npm test`。実機では写真選択／キャンセル、再起動後のアイコン、緊急停止後のバッジ、2台のFirebase同期、月曜の報酬確定を確認する。

権限ルールのテストは、JavaとFirebase CLIを用意し、ルートと `functions/` で `npm ci` した後、`firebase emulators:exec --project demo-refocus --config firebase.test.json --only firestore "npm run test:rules"` を実行する。本番のFirebaseには接続しない。
