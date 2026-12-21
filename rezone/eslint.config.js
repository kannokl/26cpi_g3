const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');
module.exports = defineConfig([
  expo,
  // React Compiler未使用の既存実装だけを互換対象にする。
  { files: ['src/components/ShockEffect.tsx', 'src/hooks/useFaceDown.ts'], rules: { 'react-hooks/refs': 'off' } },
  { files: ['src/components/ShockEffect.tsx', 'src/hooks/usePauseAlert.ts'], rules: { 'react-hooks/set-state-in-effect': 'off' } },
  { files: ['src/hooks/usePenalty.ts'], rules: { 'react-hooks/immutability': 'off' } },
  { files: ['src/services/ServicesProvider.tsx'], rules: { 'react-hooks/use-memo': 'off' } },
  { ignores: ['functions/**', 'tests/**', 'dist/**'] },
]);
