import type { FastifyReply, FastifyRequest } from 'fastify';
import { SignJWT, jwtVerify } from 'jose';
import type { AppConfig } from '../../config/env.js';

const COOKIE_NAME = 'hs_customer';
const REMEMBER_SECONDS = 30 * 24 * 60 * 60;
const SESSION_SECONDS = 24 * 60 * 60;

// Khóa ký riêng để phiên của khách không bao giờ dùng được cho API quản trị và ngược lại.
const getSecret = (config: AppConfig) => new TextEncoder().encode(`${config.jwtSecret}:customer`);

export async function startCustomerSession(
  config: AppConfig,
  reply: FastifyReply,
  customerId: string,
  remember: boolean,
) {
  const maxAge = remember ? REMEMBER_SECONDS : SESSION_SECONDS;
  const token = await new SignJWT()
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(customerId)
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .sign(getSecret(config));

  // Không chọn duy trì đăng nhập thì cookie mất khi đóng trình duyệt.
  setCookie(reply, token, remember ? maxAge : null);
}

export function endCustomerSession(reply: FastifyReply) {
  setCookie(reply, '', 0);
}

export async function readCustomerId(config: AppConfig, request: FastifyRequest): Promise<string | null> {
  const token = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1);

  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecret(config));
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

function setCookie(reply: FastifyReply, value: string, maxAge: number | null) {
  const attributes = [`${COOKIE_NAME}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (maxAge !== null) attributes.push(`Max-Age=${maxAge}`);
  if (process.env.NODE_ENV === 'production') attributes.push('Secure');
  reply.header('Set-Cookie', attributes.join('; '));
}
