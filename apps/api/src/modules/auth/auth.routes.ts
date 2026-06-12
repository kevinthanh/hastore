import type { FastifyInstance } from 'fastify';
import { AuthService } from './auth.service.js';
import { authenticateRequest } from './auth.middleware.js';
import { createRateLimitKey, InMemoryRateLimiter } from './rate-limit.js';
import { createAccessToken } from './tokens.js';

type LoginBody = {
  identifier?: string;
  email?: string;
  password?: string;
};

type ForgotPasswordBody = {
  identifier?: string;
  email?: string;
};

type ResetPasswordBody = {
  token?: string;
  password?: string;
};

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  const service = new AuthService(app.prisma);
  const loginLimiter = new InMemoryRateLimiter({
    maxAttempts: 10,
    windowMs: 15 * 60 * 1000,
  });
  const passwordResetLimiter = new InMemoryRateLimiter({
    maxAttempts: 5,
    windowMs: 15 * 60 * 1000,
  });

  app.post('/api/auth/login', async (request, reply) => {
    const body = request.body as LoginBody | undefined;
    const identifier = (body?.identifier ?? body?.email)?.trim();
    const password = body?.password ?? '';

    if (!identifier || !password) {
      return reply.code(400).send({ message: 'Tài khoản và mật khẩu là bắt buộc.' });
    }

    const rateLimit = loginLimiter.consume(createRateLimitKey(request, 'login', identifier));

    if (!rateLimit.allowed) {
      return reply
        .code(429)
        .header('Retry-After', String(rateLimit.retryAfterSeconds ?? 60))
        .send({ message: 'Bạn đăng nhập sai quá nhiều lần. Hãy thử lại sau ít phút.' });
    }

    const user = await service.validateCredentials(identifier, password);

    if (!user) {
      return reply.code(401).send({ message: 'Tài khoản hoặc mật khẩu không đúng.' });
    }

    const accessToken = await createAccessToken(app.config, user);

    return {
      accessToken,
      user,
    };
  });

  app.post('/api/auth/forgot-password', async (request, reply) => {
    const body = request.body as ForgotPasswordBody | undefined;
    const identifier = (body?.identifier ?? body?.email)?.trim();

    if (!identifier) {
      return reply.code(400).send({ message: 'Tài khoản là bắt buộc.' });
    }

    const rateLimit = passwordResetLimiter.consume(createRateLimitKey(request, 'forgot-password', identifier));

    if (!rateLimit.allowed) {
      return reply
        .code(429)
        .header('Retry-After', String(rateLimit.retryAfterSeconds ?? 60))
        .send({ message: 'Bạn yêu cầu đặt lại mật khẩu quá nhiều lần. Hãy thử lại sau ít phút.' });
    }

    const reset = await service.createPasswordReset(identifier);
    const canExposeResetToken = app.config.nodeEnv !== 'production' && app.config.allowResetTokenResponse;

    return {
      ok: true,
      message: 'Nếu tài khoản tồn tại, yêu cầu đặt lại mật khẩu đã được tạo.',
      resetToken: canExposeResetToken ? reset.resetToken : undefined,
      expiresAt: canExposeResetToken ? reset.expiresAt : undefined,
    };
  });

  app.post('/api/auth/reset-password', async (request, reply) => {
    const body = request.body as ResetPasswordBody | undefined;
    const token = body?.token?.trim();
    const password = body?.password ?? '';

    if (!token || !password) {
      return reply.code(400).send({ message: 'Token và mật khẩu là bắt buộc.' });
    }

    const rateLimit = passwordResetLimiter.consume(createRateLimitKey(request, 'reset-password'));

    if (!rateLimit.allowed) {
      return reply
        .code(429)
        .header('Retry-After', String(rateLimit.retryAfterSeconds ?? 60))
        .send({ message: 'Bạn thử reset mật khẩu quá nhiều lần. Hãy thử lại sau ít phút.' });
    }

    if (password.length < 8) {
      return reply.code(400).send({ message: 'Mật khẩu cần tối thiểu 8 ký tự.' });
    }

    const reset = await service.resetPassword(token, password);

    if (!reset) {
      return reply.code(400).send({ message: 'Reset token không hợp lệ hoặc đã hết hạn.' });
    }

    return {
      ok: true,
    };
  });

  app.get('/api/auth/me', { preHandler: (request, reply) => authenticateRequest(app, request, reply) }, async (request) => ({
    user: request.authUser,
  }));

  app.post('/api/auth/logout', { preHandler: (request, reply) => authenticateRequest(app, request, reply) }, async (request) => {
    if (request.authToken) {
      await service.revokeAccessToken({
        tokenId: request.authToken.tokenId,
        userId: request.authToken.id,
        expiresAt: request.authToken.expiresAt,
      });
    }

    return {
      ok: true,
    };
  });
}
