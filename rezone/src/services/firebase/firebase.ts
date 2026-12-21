// Firebase の初期化。キーは .env（EXPO_PUBLIC_FIREBASE_...）から読む。
// キーが空ならアプリはモックで動く（isFirebaseConfigured = false）。

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { getAuth, initializeAuth, type Auth, type Persistence } from 'firebase/auth';

// getReactNativePersistence は React Native 用ビルドにだけあり、型定義には含まれていないため取り出し方を工夫する
const getReactNativePersistence = (
  FirebaseAuth as unknown as { getReactNativePersistence?: (storage: unknown) => Persistence }
).getReactNativePersistence;
import { getFirestore, type Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '',
};

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

let cached: { app: FirebaseApp; auth: Auth; db: Firestore } | null = null;

export function getFirebase() {
  if (!isFirebaseConfigured) throw new Error('Firebase が設定されていません（.env を確認）');
  if (cached) return cached;
  const isFirst = getApps().length === 0;
  const app = isFirst ? initializeApp(firebaseConfig) : getApp();
  // ログイン状態をアプリ再起動後も保つため AsyncStorage に保存する
  const auth =
    isFirst && getReactNativePersistence
      ? initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) })
      : getAuth(app);
  const db = getFirestore(app);
  cached = { app, auth, db };
  return cached;
}
