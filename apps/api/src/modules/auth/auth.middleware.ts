import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { AuthService } from './auth.service.js';
import { verifyAccessToken } from './tokens.js';

export async function authenticateRequest(
  app: FastifyInstance,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const token = readBearerToken(request.headers.authorization);

  if (!token) {
    reply.code(401).send({ message: 'Missing authorization token.' });
    return;
  }

  try {
    const payload = await verifyAccessToken(app.config, token);
    const authService = new AuthService(app.prisma);

    if (await authService.isAccessTokenRevoked(payload.tokenId)) {
      reply.code(401).send({ message: 'Authorization token has been revoked.' });
      return;
    }

    const user = await authService.getActiveUserById(payload.id);

    if (!user) {
      reply.code(401).send({ message: 'User is not active.' });
      return;
    }

    request.authUser = user;
    request.authToken = payload;
  } catch {
    reply.code(401).send({ message: 'Invalid or expired authorization token.' });
  }
}

function readBearerToken(header: string | undefined): string | null {
  if (!header) {
    return null;
  }

  const [scheme, token] = header.split(' ');

  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    return null;
  }

  return token;
}
