import type { FastifyReply, FastifyRequest } from 'fastify';
import { SignJWT, jwtVerify } from 'jose';
import type { AppConfig } from '../../config/env.js';
import type { PrismaDb } from '../../database/prisma.js';

const COOKIE_NAME = 'hs_customer';
const REMEMBER_SECONDS = 30 * 24 * 60 * 60;
const SESSION_SECONDS = 24 * 60 * 60;

// Khóa ký riêng để phiên của khách không bao giờ dùng được cho API quản trị và ngược lại.
const getSecret = (config: AppConfig) => new TextEncoder().encode(`${config.jwtSecret}:customer`);

export async function startCustomerSession(
  config: AppConfig,
  reply: FastifyReply,
  customer: { id: string; passwordHash: string },
  remember: boolean,
) {
  const maxAge = remember ? REMEMBER_SECONDS : SESSION_SECONDS;
  const token = await new SignJWT({ v: passwordVersion(customer.passwordHash) })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(customer.id)
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .sign(getSecret(config));

  // Không chọn duy trì đăng nhập thì cookie mất khi đóng trình duyệt.
  setCookie(reply, token, remember ? maxAge : null);
}

export function endCustomerSession(reply: FastifyReply) {
  setCookie(reply, '', 0);
}

export async function readCustomerId(
  config: AppConfig,
  prisma: PrismaDb,
  request: FastifyRequest,
): Promise<string | null> {
  const token = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1);

  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecret(config));
    if (!payload.sub) return null;

    // Đổi mật khẩu thì mọi phiên đăng nhập cũ hết hiệu lực.
    const customer = await prisma.customer.findUnique({
      where: { id: payload.sub },
      select: { passwordHash: true },
    });
    return customer && payload.v === passwordVersion(customer.passwordHash) ? payload.sub : null;
  } catch {
    return null;
  }
}

// Đuôi chuỗi băm đổi mỗi lần đặt mật khẩu, và không suy ngược ra mật khẩu được.
const passwordVersion = (passwordHash: string) => passwordHash.slice(-12);

function setCookie(reply: FastifyReply, value: string, maxAge: number | null) {
  const attributes = [`${COOKIE_NAME}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (maxAge !== null) attributes.push(`Max-Age=${maxAge}`);
  if (process.env.NODE_ENV === 'production') attributes.push('Secure');
  reply.header('Set-Cookie', attributes.join('; '));
}
