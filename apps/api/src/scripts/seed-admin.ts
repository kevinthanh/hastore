import 'dotenv/config';
import { loadConfig } from '../config/env.js';
import { createPrisma } from '../database/prisma.js';
import { hashPassword } from '../modules/auth/password.js';

const config = loadConfig();
const prisma = createPrisma();

if (!config.adminPassword) {
  throw new Error('ADMIN_PASSWORD is required to seed the first admin user.');
}

const passwordHash = await hashPassword(config.adminPassword);
const adminUsername = config.adminUsername ? config.adminUsername.toLowerCase() : null;
const adminPhone = config.adminPhone || null;

const user = await prisma.user.upsert({
  where: {
    email: config.adminEmail.toLowerCase(),
  },
  update: {
    name: config.adminName,
    username: adminUsername,
    phone: adminPhone,
    passwordHash,
    role: 'admin',
    status: 'active',
  },
  create: {
    email: config.adminEmail.toLowerCase(),
    username: adminUsername,
    phone: adminPhone,
    name: config.adminName,
    passwordHash,
    role: 'admin',
    status: 'active',
  },
});

await prisma.$disconnect();

console.log(`Seeded admin user: ${user.email}`);
