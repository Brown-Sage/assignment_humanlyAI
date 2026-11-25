// Environment must be configured before any src module is imported,
// so src/lib/prisma.js picks up the test database URL.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

import { TEST_DB_URL, ensureTestDatabase } from './test-db.js';

process.env.DATABASE_URL = TEST_DB_URL;

// Lazy singletons created after env setup.
let _app;
let _prisma;

export async function getApp() {
  if (!_app) {
    const { createApp } = await import('../../src/app.js');
    _app = createApp();
  }
  return _app;
}

export async function getPrisma() {
  if (!_prisma) {
    const { prisma } = await import('../../src/lib/prisma.js');
    _prisma = prisma;
  }
  return _prisma;
}

export async function resetDatabase() {
  const prisma = await getPrisma();
  await prisma.$transaction([
    prisma.notification.deleteMany(),
    prisma.activityLog.deleteMany(),
    prisma.comment.deleteMany(),
    prisma.ticket.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

export async function createTestUser({
  name = 'Test User',
  email,
  password = 'Password1',
  role = 'USER',
} = {}) {
  const prisma = await getPrisma();
  const bcrypt = (await import('bcryptjs')).default;
  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash: await bcrypt.hash(password, 4),
      role,
    },
  });
  return { user, password };
}

export async function loginToken(email, password) {
  const request = (await import('supertest')).default;
  const app = await getApp();
  const res = await request(app).post('/api/auth/login').send({ email, password });
  return res.body.token;
}

export { ensureTestDatabase, TEST_DB_URL };
