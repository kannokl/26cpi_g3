# CLAUDE.md — Re: Zone アプリ（Expo 版）

Claude（Claude Code など）がこのリポジトリで作業するときの前提です。
Expo 共通の注意は `AGENTS.md` にもあります（Expo の API は版ごとに変わるので、記憶ではなく該当版のドキュメントを確認すること）。

## プロジェクト

スマホの使い過ぎを抑える **スマホアプリ ＋ 腕輪型デバイス**。このリポジトリはスマホアプリ側。
開発期間 2026/12/1〜2027/1/25。検証（A/B テスト・SUS）は 1/11〜1/24 で、**この期間はバージョンを固定**する。

## 最重要の安全制約

- **人体への通電は一切行わない。** 腕輪の出力はすべて模擬出力。通電・電気刺激のコードや設定を追加・提案しない。
- **どの終わり方でも、終了時は最初に `bracelet.send('stopOutput')` を送る。**（`useFocusSession` の終了処理）
- 腕輪の切断（`disconnected`）を受けたら、フォーカスを `braceletLost` で終了する。
- 安全に関わる処理を変えたら、テストを追加・更新する。

## 技術スタック

- Expo SDK 58 / React Native / TypeScript / Expo Router（`src/app/`）
- 開発は **Windows ＋ iPhone の Expo Go**。Mac・Xcode は使わない前提
- グループ共有：Firebase（匿名認証＋Firestore）。`.env` が空ならモックで動く
- センサー：`expo-sensors` の Accelerometer。画面の自動ロック防止：`expo-keep-awake`
- 保存：AsyncStorage

## Expo Go の制約（守ること）

- **Expo Go に入っていないネイティブモジュールを追加しない。** BLE・Screen Time API などは開発用ビルドが必要なので、追加する前にチームに確認する。
- パッケージは `npx expo install <名前>` で入れる（SDK に合う版になる）。
- 腕輪は `MockBraceletService` で代用中。本物は `BraceletService` を実装して `ServicesProvider` で差し替える。

## 構成のルール

- `src/logic/` は React に依存しない純粋な関数・クラスにする（状態遷移 `focusMachine.ts`、伏せ判定 `faceDownDetector.ts`）。副作用は `src/hooks/` に置く。
- 画面（`src/app/`）は `useServices()` 経由でだけ機能を使い、Firebase などを直接 import しない。
- `src/types.ts` と `src/services/interfaces.ts` は画面担当と機能担当の境界。変更するときは影響範囲を説明する。
- 閾値・時間は `src/config.ts` にまとめ、ハードコードしない。
- グループで共有するのはフォーカスの時間・回数、週のポイント、緊急停止回数、表示名と選択したプロフィールアイコン。日報・アプリ別使用状況・写真フォルダ全体は送らない。写真アイコンは本人が選択した画像を128pxに縮小して共有する。

## フォーカスモードの仕様（現状）

- 開始 → `waiting`（伏せ待ち）→ 伏せが 1.5 秒続くと `running`
- `running` 中に持ち上げる／アプリから離れる → `paused`（中断回数 +1）。伏せ直すと再開
- 終了：予定時間に達する（`completed`）／日報を書いて終了（`manual`。「今回やったこと」「次回やること」を各 `CONFIG.focus.exitReportMinChars` 文字以上。日報は記録と CSV に残り、グループには送らない）／緊急終了（`emergency`、罰なし扱い）／腕輪切断（`braceletLost`）
- 伏せ判定はヒステリシスあり（符号補正後の z > 0.95 で伏せ、z < 0.3 で表向き、その間は変えない）。初回起動時に伏せの設定（`calibrate` 画面）で実際に伏せた z を測り、判定の符号を決める（`faceDownParams`）。しきい値は較正結果で下げない。設定画面からやり直せる
- 自動スタート：ホーム画面を開いたまま伏せると `CONFIG.focus.autoStartMinutes` 分で開始（設定でオフ可）。一度表向きを確認してから判定する。iOS ではアプリを閉じている間・画面ロック中はセンサーを読めないため、アプリ外からの自動開始はできない
- 中断は 1 回につき `CONFIG.focus.pauseLimitSec`（5 分）まで。伏せ直して集中を再開するとリセットし、次の中断では5分から数える。中断中は残りをカウントダウン表示し、使い切ると中断中は罰。「電撃の演出（画面）」「振動」「音」は設定で個別に選ぶ。画面演出は初期設定でオン（`usePauseAlert` / `usePenalty` / `ShockEffect`）。記録とポイント計算にはリセットしない中断の合計秒数（`pausedSeconds`）を使う。すべてスマホ本体での出力で、腕輪へのコマンドは送らない。日報を書いている間は罰を止める。全画面フラッシュは 2 回/秒以下、Reduce Motion 時は静止表示
- **罰の選択肢に電流・電気刺激は入れない**（安全制約）。写真の共有は本人が設定で選択したプロフィールアイコンだけを対象にする。

## コマンド

```
npx expo start          # 開発サーバー（iPhone の Expo Go で QR を読む）
npx expo start --tunnel # 同じ Wi-Fi でつながらないとき
npx tsc --noEmit        # 型チェック（作業の最後に必ず実行）
```

## 未確定事項（勝手に決めない）

- 制限の解除条件、途中終了したときの扱い（ランキングへの影響、模擬出力の有無）
- 腕輪の通信方式と模擬出力の手段
- 使用時間の計測方法（iOS では Screen Time の数値をアプリで受け取れない）
- A/B のグループ分け、ログ項目の最終形
