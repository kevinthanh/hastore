import type { Session } from './auth.types';

const SESSION_KEY = 'hastore_auth_session';

export function readSession(): Session | null {
  const rawSession = localStorage.getItem(SESSION_KEY);

  if (!rawSession) {
    return null;
  }

  try {
    const session = JSON.parse(rawSession) as Partial<Session>;
    return session.accessToken && session.user ? (session as Session) : null;
  } catch {
    clearSession();
    return null;
  }
}

export function writeSession(session: Session): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

