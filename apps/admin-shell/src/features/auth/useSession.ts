import { useCallback, useEffect, useState } from 'react';
import { getCurrentUser, login as loginRequest, logout as logoutRequest } from './auth.api';
import { clearSession, readSession, writeSession } from './auth.storage';
import type { LoginValues, Session } from './auth.types';

export function useSession() {
  const [session, setSession] = useState<Session | null>(() => readSession());
  const [checkingSession, setCheckingSession] = useState(() => session !== null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  useEffect(() => {
    const currentSession = readSession();

    if (!currentSession) {
      return;
    }

    void getCurrentUser(currentSession.accessToken)
      .then((user) => {
        const nextSession = {
          accessToken: currentSession.accessToken,
          user,
        };
        writeSession(nextSession);
        setSession(nextSession);
      })
      .catch(() => {
        clearSession();
        setSession(null);
      })
      .finally(() => setCheckingSession(false));
  }, []);

  const login = useCallback(async (values: LoginValues): Promise<void> => {
    setLoginLoading(true);
    setLoginError(null);

    try {
      const nextSession = await loginRequest(values);
      writeSession(nextSession);
      setSession(nextSession);
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Đăng nhập thất bại.');
    } finally {
      setLoginLoading(false);
    }
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    if (session?.accessToken) {
      try {
        await logoutRequest(session.accessToken);
      } catch {
        // Logout is stateless on the server, so local cleanup is enough.
      }
    }

    clearSession();
    setSession(null);
  }, [session]);

  return {
    checkingSession,
    login,
    loginError,
    loginLoading,
    logout,
    session,
  };
}

