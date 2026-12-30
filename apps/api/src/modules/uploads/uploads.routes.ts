import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';
import { authenticateRequest } from '../auth/auth.middleware.js';

export const UPLOAD_URL_PREFIX = '/uploads/';

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export async function registerUploadRoutes(app: FastifyInstance): Promise<void> {
  const uploadRoot = path.resolve(app.config.uploadDir);
  await mkdir(uploadRoot, { recursive: true });

  await app.register(multipart, {
    limits: {
      fileSize: app.config.maxUploadBytes,
      files: 1,
    },
  });

  await app.register(fastifyStatic, {
    root: uploadRoot,
    prefix: UPLOAD_URL_PREFIX,
    decorateReply: false,
  });

  app.post('/api/uploads/images', { preHandler: (request, reply) => authenticateRequest(app, request, reply) }, async (request, reply) => {
    let file;

    try {
      file = await request.file();
    } catch {
      return reply.code(400).send({ message: 'Yêu cầu upload không hợp lệ.' });
    }

    if (!file) {
      return reply.code(400).send({ message: 'Chưa chọn file ảnh.' });
    }

    const extension = IMAGE_EXTENSIONS[file.mimetype];

    if (!extension) {
      return reply.code(400).send({ message: 'Chỉ hỗ trợ ảnh JPG, PNG, WEBP hoặc GIF.' });
    }

    let buffer: Buffer;

    try {
      buffer = await file.toBuffer();
    } catch (error) {
      if ((error as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') {
        const maxMb = Math.round((app.config.maxUploadBytes / 1024 / 1024) * 10) / 10;
        return reply.code(413).send({ message: `Ảnh vượt quá dung lượng cho phép (${maxMb}MB).` });
      }

      throw error;
    }

    const fileName = `${randomUUID()}${extension}`;
    await writeFile(path.join(uploadRoot, fileName), buffer);

    return reply.code(201).send({
      url: `${UPLOAD_URL_PREFIX}${fileName}`,
      fileName,
      size: buffer.length,
    });
  });
}
