import type { Avatar } from '@/types';
export const PRESET_AVATARS = [
  { id: 'leaf', symbol: '🌿', label: '葉' }, { id: 'cat', symbol: '🐱', label: 'ねこ' },
  { id: 'dog', symbol: '🐶', label: 'いぬ' }, { id: 'fox', symbol: '🦊', label: 'きつね' },
  { id: 'bear', symbol: '🐻', label: 'くま' }, { id: 'star', symbol: '⭐', label: '星' },
] as const;
export const DEFAULT_AVATAR: Avatar = { kind: 'preset', value: 'leaf' };
export function validAvatar(value: unknown): Avatar {
  const v = value as Avatar | null;
  if (v?.kind === 'preset' && PRESET_AVATARS.some(p => p.id === v.value)) return v;
  if (v?.kind === 'photo' && typeof v.value === 'string' && v.value.startsWith('data:image/jpeg;base64,') && v.value.length <= 60000) return v;
  return DEFAULT_AVATAR;
}
