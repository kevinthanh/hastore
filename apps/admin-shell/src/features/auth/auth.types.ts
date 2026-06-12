export type LoginValues = {
  identifier: string;
  password: string;
  remember?: boolean;
};

export type ForgotPasswordValues = {
  identifier: string;
};

export type ResetPasswordValues = {
  token: string;
  password: string;
  confirmPassword: string;
};

export type AuthUser = {
  id: string;
  email: string;
  username: string | null;
  phone: string | null;
  name: string;
  role: string;
};

export type Session = {
  accessToken: string;
  user: AuthUser;
};

