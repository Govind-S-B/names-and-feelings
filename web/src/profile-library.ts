import type { CardChange, LibraryProfile, LibraryUser, ProfileCard } from '../../core/library';

export async function libraryRequest<T>(path: string, method = 'GET', value?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, { method, cache: 'no-store',
      headers: value === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: value === undefined ? undefined : JSON.stringify(value), signal: AbortSignal.timeout(10000) });
  } catch { throw new Error('Profile storage is unavailable. Start the local server and retry. Your action has not been confirmed.'); }
  let data;
  try { data = await response.json(); }
  catch { throw new Error('Profile storage is unavailable. Run the app with npm run dev.'); }
  if (!response.ok) throw new Error(data.error ?? 'Profile storage failed. Try again.');
  return data;
}
export const listProfiles = () => libraryRequest<{ user: LibraryUser; profiles: LibraryProfile[] }>('profiles');
export const createProfile = (name: string) => libraryRequest<LibraryProfile>('profiles', 'POST', { name });
export const deleteProfile = (id: string) => libraryRequest<{ deleted: true }>(`profiles/${encodeURIComponent(id)}`, 'DELETE');
export const loadProfileCards = (id: string) => libraryRequest<ProfileCard[]>(`profiles/${encodeURIComponent(id)}/cards`);
export const updateProfileCard = (id: string, change: CardChange) => libraryRequest<ProfileCard | null>(`profiles/${encodeURIComponent(id)}/cards`, 'PATCH', change);
export const importSavedCards = (id: string, cards: unknown) => libraryRequest<ProfileCard[]>(`profiles/${encodeURIComponent(id)}/import-saved`, 'POST', { cards });
