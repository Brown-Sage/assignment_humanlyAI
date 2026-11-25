import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

import {
  ensureTestDatabase,
  getApp,
  getPrisma,
  resetDatabase,
  createTestUser,
  loginToken,
} from './helpers/test-app.js';

let app;
let prisma;
let userToken;
let otherUserToken;
let adminToken;
let ticketId;

async function createTicket(token, title) {
  const res = await request(app)
    .post('/api/tickets')
    .set('Authorization', `Bearer ${token}`)
    .send({
      title,
      description: 'Description used for comment testing purposes here.',
      category: 'TECHNICAL',
    });
  return res.body.ticket.id;
}

before(async () => {
  await ensureTestDatabase();
  app = await getApp();
  prisma = await getPrisma();
  await resetDatabase();

  await createTestUser({ email: 'author@test.com', name: 'Author' });
  await createTestUser({ email: 'stranger@test.com', name: 'Stranger' });
  await createTestUser({ email: 'root@test.com', name: 'Root', role: 'ADMIN' });

  userToken = await loginToken('author@test.com', 'Password1');
  otherUserToken = await loginToken('stranger@test.com', 'Password1');
  adminToken = await loginToken('root@test.com', 'Password1');
  ticketId = await createTicket(userToken, 'Comment flow ticket');
});

after(async () => {
  await prisma.$disconnect();
});

describe('Comments API', () => {
  it('author adds a comment to own ticket', async () => {
    const res = await request(app)
      .post(`/api/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ body: 'Here is more context about the issue.' });

    assert.equal(res.status, 201);
    assert.equal(res.body.comment.author.role, 'USER');
  });

  it('admin responds to any ticket', async () => {
    const res = await request(app)
      .post(`/api/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ body: 'Thanks, our team is looking into it.' });

    assert.equal(res.status, 201);
    assert.equal(res.body.comment.author.role, 'ADMIN');
  });

  it('stranger cannot comment on a foreign ticket', async () => {
    const res = await request(app)
      .post(`/api/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${otherUserToken}`)
      .send({ body: 'I should not be allowed to post this.' });

    assert.equal(res.status, 403);
  });

  it('stranger cannot list comments of a foreign ticket', async () => {
    const res = await request(app)
      .get(`/api/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${otherUserToken}`);

    assert.equal(res.status, 403);
  });

  it('lists comments oldest-first with author info', async () => {
    const res = await request(app)
      .get(`/api/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${userToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.comments.length, 2);
    assert.equal(res.body.comments[0].author.role, 'USER');
    assert.equal(res.body.comments[1].author.role, 'ADMIN');
  });

  it('rejects empty comments', async () => {
    const res = await request(app)
      .post(`/api/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ body: '   ' });

    assert.equal(res.status, 400);
  });

  it('comment event creates activity log and notifies the right people', async () => {
    // Admin comments -> ticket author gets notified.
    await request(app)
      .post(`/api/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ body: 'One more update from the support team.' });

    await new Promise((r) => setTimeout(r, 200));

    const logs = await prisma.activityLog.findMany({
      where: { ticketId, type: 'COMMENT_ADDED' },
    });
    assert.equal(logs.length, 3);

    const author = await prisma.user.findUnique({ where: { email: 'author@test.com' } });
    const notifications = await prisma.notification.findMany({
      where: { ticketId, userId: author.id, type: 'COMMENT_ADDED' },
    });
    assert.equal(notifications.length, 2); // two admin comments

    // When the author comments, admins get notified instead.
    const admin = await prisma.user.findUnique({ where: { email: 'root@test.com' } });
    const adminNotifications = await prisma.notification.findMany({
      where: { ticketId, userId: admin.id, type: 'COMMENT_ADDED' },
    });
    assert.equal(adminNotifications.length, 1); // from the author's single comment
  });
});

describe('RBAC & Admin API', () => {
  it('blocks user from admin stats', async () => {
    const res = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(res.status, 403);
  });

  it('blocks user from activity logs', async () => {
    const res = await request(app)
      .get('/api/admin/activity-logs')
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(res.status, 403);
  });

  it('allows admin to fetch stats', async () => {
    const res = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.ok(res.body.totals.tickets >= 1);
    assert.ok(typeof res.body.byStatus === 'object');
  });

  it('allows admin to fetch paginated activity logs', async () => {
    const res = await request(app)
      .get('/api/admin/activity-logs?limit=5')
      .set('Authorization', `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.ok(res.body.logs.length >= 1);
    assert.ok(res.body.pagination.total >= 1);
  });

  it('returns 401 without token on protected routes', async () => {
    const res = await request(app).get('/api/tickets');
    assert.equal(res.status, 401);
  });

  it('returns 404 for unknown routes', async () => {
    const res = await request(app).get('/api/nope');
    assert.equal(res.status, 404);
  });
});
