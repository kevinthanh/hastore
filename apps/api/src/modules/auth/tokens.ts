import { randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import type { AppConfig } from '../../config/env.js';
import type { AccessTokenPayload, AuthUser, StreamTokenPayload } from './auth.types.js';

const ORDER_STREAM_TOKEN_TTL = '5m';
export const ORDER_STREAM_TOKEN_TTL_SECONDS = 5 * 60;

export async function createAccessToken(config: AppConfig, user: AuthUser): Promise<string> {
  const tokenId = randomUUID();

  return new SignJWT({
    email: user.email,
    username: user.username,
    phone: user.phone,
    name: user.name,
    role: user.role,
    tokenType: 'access',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setJti(tokenId)
    .setIssuedAt()
    .setExpirationTime(config.jwtExpiresIn)
    .sign(getSecret(config));
}

export async function verifyAccessToken(config: AppConfig, token: string): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, getSecret(config));

  if (
    payload.tokenType !== 'access' ||
    typeof payload.sub !== 'string' ||
    typeof payload.jti !== 'string' ||
    typeof payload.exp !== 'number' ||
    typeof payload.email !== 'string' ||
    typeof payload.name !== 'string' ||
    typeof payload.role !== 'string'
  ) {
    throw new Error('Invalid access token payload.');
  }

  return {
    id: payload.sub,
    tokenId: payload.jti,
    expiresAt: new Date(payload.exp * 1000),
    email: payload.email,
    username: typeof payload.username === 'string' ? payload.username : null,
    phone: typeof payload.phone === 'string' ? payload.phone : null,
    name: payload.name,
    role: payload.role,
    tokenType: 'access',
  };
}

export async function createOrderStreamToken(
  config: AppConfig,
  user: AuthUser,
  parentTokenId: string,
): Promise<string> {
  const tokenId = randomUUID();

  return new SignJWT({
    parentTokenId,
    tokenType: 'orders-stream',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setJti(tokenId)
    .setIssuedAt()
    .setExpirationTime(ORDER_STREAM_TOKEN_TTL)
    .sign(getSecret(config));
}

export async function verifyOrderStreamToken(config: AppConfig, token: string): Promise<StreamTokenPayload> {
  const { payload } = await jwtVerify(token, getSecret(config));

  if (
    payload.tokenType !== 'orders-stream' ||
    typeof payload.sub !== 'string' ||
    typeof payload.jti !== 'string' ||
    typeof payload.exp !== 'number' ||
    typeof payload.parentTokenId !== 'string'
  ) {
    throw new Error('Invalid order stream token payload.');
  }

  return {
    id: payload.sub,
    tokenId: payload.jti,
    parentTokenId: payload.parentTokenId,
    expiresAt: new Date(payload.exp * 1000),
    tokenType: 'orders-stream',
  };
}

function getSecret(config: AppConfig): Uint8Array {
  return new TextEncoder().encode(config.jwtSecret);
}
