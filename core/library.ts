import { validIdentity, type Identity } from './identity';

export type Preference = 'liked' | 'disliked' | null;
export interface LibraryUser { id: string; name: string }
export interface LibraryProfile { id: string; userId: string; name: string }
export interface ProfileCard {
  profileId: string;
  userId: string;
  card: Identity;
  preference: Preference;
  saved: boolean;
}
export interface CardChange { card: Identity; preference?: Preference; saved?: boolean }
export function readCardChange(value: unknown): CardChange {
  const change = value as CardChange;
  if (!change || typeof change !== 'object' || Array.isArray(change) ||
      Object.keys(change).some(k => !['card', 'preference', 'saved'].includes(k)) ||
      !validIdentity(change.card) ||
      (!Object.hasOwn(change, 'preference') && !Object.hasOwn(change, 'saved')) ||
      (Object.hasOwn(change, 'preference') && ![null, 'liked', 'disliked'].includes(change.preference!)) ||
      (Object.hasOwn(change, 'saved') && typeof change.saved !== 'boolean'))
    throw new Error('Use a complete saved card and a valid preference or saved status.');
  return structuredClone(change);
}
