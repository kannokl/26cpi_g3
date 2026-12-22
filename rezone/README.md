# Re: Zone（Expo 版）

Windows で開発し、iPhone の **Expo Go** で表示を確認しながら作るための雛形です。
画面設計・グループ共有・伏せ検知（フォーカスモード）が入っています。

---

## 1. 準備（Windows・最初の 1 回だけ）

1. **Node.js（LTS 版）** を https://nodejs.org からインストールする
2. **VS Code** を入れる（推奨）
3. **Git** を入れる（チームで共有する場合）
4. iPhone に App Store から **Expo Go** を入れる
   - Expo Go は最新の Expo SDK にしか対応しません。このプロジェクトは **SDK 58** です。
     Expo Go を開いて「SDK が合わない」と出たら、Expo Go を最新に更新してください。

## 2. 起動する

PowerShell（またはVS Codeのターミナル）で：

```powershell
cd rezone
npm install
npx expo start
```

ターミナルに QR コードが出たら、**iPhone の標準カメラ**で読み取ると Expo Go で開きます。
ファイルを保存するたびに、iPhone の画面がすぐ書き換わります。

### つながらないとき
- PC と iPhone を **同じ Wi-Fi** につなぐ
- 大学の Wi-Fi などで端末同士の通信が禁止されている場合は、トンネル接続を使う：
  ```powershell
  npx expo start --tunnel
  ```
- Windows のファイアウォールで Node.js の通信を「許可」する
- 表示がおかしいときはキャッシュを消して起動：`npx expo start --clear`

## 3. 使ってみる

| 画面 | できること |
|---|---|
| ホーム | 今日のフォーカス時間、フォーカスの開始（1 分は動作確認用） |
| フォーカス | 伏せると計測開始、持ち上げると中断、中断は1回につき5分まで（再開するとリセット）、上限到達中の中断では選択した画面演出・振動・音、日報を書いて終了、緊急終了 |
| グループ | グループ作成・招待コードで参加・週ごとのポイント／作業時間ランキング・緊急停止バッジ |
| 履歴 | フォーカスの記録一覧、CSV の共有（検証の集計用） |
| 設定 | 表示名、プロフィールアイコン（既定／写真）、**伏せの設定のやり直し・センサー確認**、腕輪モックの切断テスト |

**初回は「伏せの設定」が開きます。画面を上にして水平に持ち、測定ボタンを押してから、机に画面を下にして置いてください。**
設定後も判定がおかしい場合は「設定 > 伏せの設定をやり直す」を使ってください。

## 4. グループ共有を Firebase で動かす

週次ポイント・100pt報酬・アイコンの仕様と追加のデプロイ手順は [GROUP_POINTS.md](GROUP_POINTS.md) を参照してください。

`.env` がない（またはキーが空）の間は、グループ共有は**モック（この端末内だけ・ダミーのメンバー入り）**で動きます。
複数台で共有するには：

1. https://console.firebase.google.com でプロジェクトを作成
2. 「アプリを追加」→ **ウェブ（</>）** を選び、表示された設定値を控える
3. 「Authentication」→「Sign-in method」で **匿名** を有効にする
4. 「Firestore Database」を作成し、「ルール」に `firestore.rules` の内容を貼って公開
5. `.env.example` を `.env` という名前でコピーし、手順 2 の値を入れる
6. `npx expo start --clear` で起動し直す（設定画面の「接続先」が Firebase になれば成功）

## 5. フォルダ構成

```
src/
├─ app/                  画面（Expo Router。ファイル＝画面）
│   ├─ _layout.tsx       全体の枠（サービスの用意、画面遷移）
│   ├─ focus.tsx         フォーカス画面
│   └─ (tabs)/           下のタブ：ホーム・グループ・履歴・設定
├─ components/ui.tsx     共通の部品と色
├─ hooks/                画面と機能をつなぐフック（伏せ検知、フォーカス実行、グループ送信）
├─ logic/                純粋なロジック（状態遷移、伏せ判定、日付）→ 単体テストしやすい
├─ services/
│   ├─ interfaces.ts     機能のインターフェース（境界）
│   ├─ ServicesProvider.tsx  本物／モックの切り替え
│   ├─ LogStore.ts       記録の保存・CSV
│   ├─ SettingsStore.ts  設定の保存
│   ├─ firebase/         Firebase 版のグループ共有
│   └─ mock/             モック（グループ・腕輪）
├─ config.ts             閾値・時間の設定
└─ types.ts              共有する型（境界）
```

**分担の目安**
- 画面担当：`src/app/`、`src/components/`
- 機能担当：`src/logic/`、`src/services/`、`src/hooks/`
- 両者で相談して変える：`src/types.ts`、`src/services/interfaces.ts`

## 6. Expo Go でできないこと

- **腕輪との BLE 通信**と **Screen Time API** は Expo Go では動きません。
  今は `MockBraceletService`（コマンドをログに出すだけ）で代わりをしています。
- 使う段階になったら、開発用ビルド（`npx eas-cli@latest build --profile development`）が必要です。
  iPhone に入れるには有料の Apple Developer Program への登録が必要です。
- アプリを閉じている間の計測はできません（フォーカス中はアプリを開いたまま伏せる設計）。

## 7. よく使うコマンド

```powershell
npx expo start          # 開発サーバー起動
npx expo start --clear  # キャッシュを消して起動
npx tsc --noEmit        # 型チェック
npx expo install <名前>  # パッケージ追加（SDK に合う版が入る。npm install より優先）
```
