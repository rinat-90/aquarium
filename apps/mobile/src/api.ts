import * as SecureStore from 'expo-secure-store';

// Simulator: localhost. Physical phone: set EXPO_PUBLIC_API_URL to your Mac LAN IP or HTTPS API.
const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/$/, '');
const COOKIE_KEY = 'finny-session-cookie';
let sessionCookie: string | null = null;
export const getSessionCookie = () => sessionCookie;

export type Fish = { id: string; name: string; species: string; bodyColor?: string; finColor?: string; size?: number; createdAt?: string; paintKey?: string | null; headDirection?: 'left' | 'right' | null };
export type AquariumAppearance = {
  themeId?: string | null;
  background: 'ocean' | 'coral' | 'deep-sea' | 'fantasy';
  substrate: 'sand' | 'pebbles' | 'dark-gravel' | 'white-sand';
  decorations: string[];
  decorationInstances: { id: string; assetId: string; x: number; depth: number; scale: number; rotation: number; color?: string }[];
  lighting: 'sunny' | 'soft' | 'night';
  bubbles: 'none' | 'some' | 'lots';
};
export const DEFAULT_APPEARANCE: AquariumAppearance = { themeId: null, background: 'ocean', substrate: 'sand', decorations: [], decorationInstances: [], lighting: 'soft', bubbles: 'some' };
export type Aquarium = { id: string; name: string; themeId: string | null; fish: Fish[]; isDefault: boolean; appearance?: AquariumAppearance | null };

export async function restoreCookie() {
  sessionCookie = await SecureStore.getItemAsync(COOKIE_KEY);
}

export async function clearCookie() {
  sessionCookie = null;
  await SecureStore.deleteItemAsync(COOKIE_KEY);
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body) headers['Content-Type'] = 'application/json';
  if (sessionCookie) headers.Cookie = sessionCookie;
  const requestHeaders: Record<string, string> = {
    ...headers,
    ...(options.headers as Record<string, string> || {}),
    Origin: process.env.EXPO_PUBLIC_WEB_URL || 'http://localhost:5173',
  };

  if (path.startsWith('/api/auth/')) {
    console.log('[Drawarium auth request]', {
      path,
      apiUrl: API_URL,
      origin: requestHeaders.Origin,
    });
  }

  if (path.startsWith('/api/auth/')) {
    console.log('[Drawarium cookie diagnostic]', {
      path,
      outgoingCookieName: sessionCookie?.split('=')[0] ?? null,
      outgoingCookiePresent: !!requestHeaders.Cookie,
    });
  }
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: requestHeaders,
    credentials: 'omit',
  });
  if (path === '/api/auth/sign-in/email') {
    const rawCookie = response.headers.get('set-cookie');
    console.log('[Drawarium login cookie]', {
      status: response.status,
      cookieNames: rawCookie
        ? [...rawCookie.matchAll(/(?:^|,\\s*)([^=;,\\s]+)=/g)]
            .map(match => match[1])
        : [],
    });
  }
  const cookie = response.headers.get('set-cookie');
  if (cookie && path.startsWith('/api/auth/')) {
    // Persist only the session token, not arbitrary Set-Cookie attributes.
    const token = cookie
      .split(/,\s*(?=[^;\s]+=)/)
      .map(c => c.trim().split(';')[0])
      .find(c => /^(?:__Secure-|__Host-)?better-auth\.session_token=/.test(c));
    if (token) {
      sessionCookie = token;
      await SecureStore.setItemAsync(COOKIE_KEY, token);
    }
  }
  if (path.startsWith('/api/auth/')) {
    console.log('[Drawarium session debug]', {
      path,
      status: response.status,
      hasSetCookie: !!response.headers.get('set-cookie'),
      hasStoredSession: !!sessionCookie,
    });
  }
  const data = await response.json().catch(() => null);

  if (path === '/api/auth/get-session') {
    console.log('[Drawarium session result]', {
      status: response.status,
      hasUser: !!data?.user,
      hasSession: !!data?.session,
      userIdPresent: !!data?.user?.id,
    });
  }

  if (!response.ok) throw new Error(data?.message || data?.error?.message || data?.error || `Request failed (${response.status})`);
  return data as T;
}

export type Session = { user: { id: string; name: string; email: string } } | null;
export const getSession = () => request<Session>('/api/auth/get-session');
export const signIn = (email: string, password: string) => request('/api/auth/sign-in/email', { method: 'POST', body: JSON.stringify({ email, password }) });
export const signUp = (name: string, email: string, password: string) => request('/api/auth/sign-up/email', { method: 'POST', body: JSON.stringify({ name, email, password }) });
export const signOut = async () => { try { await request('/api/auth/sign-out', { method: 'POST', body: '{}' }); } finally { await clearCookie(); } };
export const listAquariums = () => request<Aquarium[]>('/aquariums');
export const getAquarium = (id: string) => request<Aquarium>(`/aquariums/${encodeURIComponent(id)}`);
export const createAquarium = (name: string) => request<Aquarium>('/aquariums', { method: 'POST', body: JSON.stringify({ name }) });
export { API_URL };

export const renameAquarium = (id: string, name: string) => request<Aquarium>(`/aquariums/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ name }) });
export const saveAquariumAppearance = (id: string, appearance: AquariumAppearance) => request<Aquarium>(`/aquariums/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ appearance }) });
export const setDefaultAquarium = (id: string) => request<unknown>(`/aquariums/${encodeURIComponent(id)}/default`, { method: 'PATCH' });

// Authenticated fish textures: never expose the session cookie to the WebView.
export async function getFishTextureDataUri(fishId: string): Promise<string> {
  const FS = await import('expo-file-system/legacy');
  const uri = `${FS.cacheDirectory}finny-texture-${encodeURIComponent(fishId)}.png`;
  const result = await FS.downloadAsync(`${API_URL}/fish/${encodeURIComponent(fishId)}/texture`, uri, {
    headers: sessionCookie ? { Cookie: sessionCookie } : {},
  });
  if (result.status !== 200) throw new Error(`Texture request failed (${result.status})`);
  const base64 = await FS.readAsStringAsync(result.uri, { encoding: FS.EncodingType.Base64 });
  return `data:image/png;base64,${base64}`;
}

// Save a scanned fish using the same create -> PNG upload flow as the web app.
export async function saveScannedFish(aquariumId: string, pngDataUri: string, headDirection: 'left' | 'right' = 'left', size = 1): Promise<Fish> {
  if (!/^data:image\/png;base64,/.test(pngDataUri)) throw new Error('The processed fish is not a PNG image.');
  if (!Number.isFinite(size) || size < 0.5 || size > 2) throw new Error('Invalid fish size.');
  const aquarium = await getAquarium(aquariumId);
  const used = aquarium.fish.reduce((sum, fish) => sum + (fish.size ?? 1) ** 2, 0);
  if (used + size * size > 30.0001) throw new Error('Not enough space in this aquarium.');
  const created = await request<Fish>('/fish', {
    method: 'POST',
    body: JSON.stringify({name: `Fish ${aquarium.fish.length + 1}`, species: 'drawn', bodyColor: '#4F9CF9', finColor: '#3B82F6', size, headDirection, aquariumId}),
  });
  try {
    const FS = await import('expo-file-system/legacy');
    const uri = `${FS.cacheDirectory}drawarium-upload-${created.id}.png`;
    try {
      await FS.writeAsStringAsync(uri, pngDataUri.slice('data:image/png;base64,'.length), {encoding: FS.EncodingType.Base64});
      // React Native's fetch/FormData rejects URI-backed file parts in some Expo runtimes.
      // Use Expo's native multipart uploader for the PNG file instead.
      const result = await FS.uploadAsync(
        `${API_URL}/fish/${encodeURIComponent(created.id)}/texture`,
        uri,
        {
          httpMethod: 'POST',
          uploadType: FS.FileSystemUploadType.MULTIPART,
          fieldName: 'texture',
          mimeType: 'image/png',
          headers: {
            Accept: 'application/json',
            ...(sessionCookie ? {Cookie: sessionCookie} : {}),
            Origin: process.env.EXPO_PUBLIC_WEB_URL || 'http://localhost:5173',
          },
        },
      );
      if (result.status < 200 || result.status >= 300) {
        let detail: any = null;
        try { detail = JSON.parse(result.body); } catch { /* non-JSON response */ }
        const message = detail?.error?.message || detail?.error || detail?.message;
        throw new Error(typeof message === 'string' ? message : `Texture upload failed (${result.status}): ${result.body.slice(0, 240)}`);
      }
    } finally { await FS.deleteAsync(uri, {idempotent: true}).catch(() => {}); }
    return created;
  } catch (error) {
    await request(`/fish/${encodeURIComponent(created.id)}`, {method: 'DELETE'}).catch(() => {});
    throw error;
  }
}

export const updateFish = (id: string, changes: {name?:string;aquariumId?:string}) => request<Fish>(`/fish/${encodeURIComponent(id)}`, {method:'PATCH',body:JSON.stringify(changes)});
export const releaseFish = (id: string) => request<unknown>(`/fish/${encodeURIComponent(id)}`, {method:'DELETE'});
