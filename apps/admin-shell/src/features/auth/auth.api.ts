import { API_BASE_URL } from '../../config';
import type { AuthUser, LoginValues, Session } from './auth.types';

export async function login(values: LoginValues): Promise<Session> {
  const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      identifier: values.identifier.trim(),
      password: values.password,
    }),
  });

  if (!response.ok) {
    throw new Error('TÃ i khoáº£n hoáº·c máº­t kháº©u khÃ´ng Ä‘Ãºng.');
  }

  return (await response.json()) as Session;
}

export async function getCurrentUser(accessToken: string): Promise<AuthUser> {
  const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new Error('PhiÃªn Ä‘Äƒng nháº­p Ä‘Ã£ háº¿t háº¡n.');
  }

  const data = (await response.json()) as { user: AuthUser };
  return data.user;
}

export async function logout(accessToken: string): Promise<void> {
  await fetch(`${API_BASE_URL}/api/auth/logout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: '{}',
  });
}

export async function forgotPassword(identifier: string): Promise<{ resetToken?: string }> {
  const response = await fetch(`${API_BASE_URL}/api/auth/forgot-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      identifier: identifier.trim(),
    }),
  });

  if (!response.ok) {
    throw new Error('KhÃ´ng táº¡o Ä‘Æ°á»£c yÃªu cáº§u Ä‘áº·t láº¡i máº­t kháº©u.');
  }

  return (await response.json()) as { resetToken?: string };
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      token: token.trim(),
      password,
    }),
  });

  if (!response.ok) {
    throw new Error('Reset token khÃ´ng há»£p lá»‡ hoáº·c Ä‘Ã£ háº¿t háº¡n.');
  }
}
