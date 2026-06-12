export type AuthUser = {
  id: string;
  email: string;
  username: string | null;
  phone: string | null;
  name: string;
  role: string;
};

export type AccessTokenPayload = AuthUser & {
  tokenId: string;
  expiresAt: Date;
  tokenType: 'access';
};

export type StreamTokenPayload = {
  id: string;
  tokenId: string;
  parentTokenId: string;
  expiresAt: Date;
  tokenType: 'orders-stream';
};
