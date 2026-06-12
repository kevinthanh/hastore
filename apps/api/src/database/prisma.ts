import { PrismaClient } from '@prisma/client';

export type PrismaDb = PrismaClient;

export function createPrisma(): PrismaDb {
  return new PrismaClient();
}

