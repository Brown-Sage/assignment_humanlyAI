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

before(async () => {
  await ensureTestDatabase();
  app = await getApp();
  prisma = await getPrisma();
  await resetDatabase();

  const { user } = await createTestUser({ email: 'owner@test.com', name: 'Owner' });
  await createTestUser({ email: 'other@test.com', name: 'Other' });
  await createTestUser({ email: 'admin@test.com', name: 'Admin', role: 'ADMIN' });

  userToken = await loginToken('owner@test.com', 'Password1');
  otherUserToken = await loginToken('other@test.com', 'Password1');
  adminToken = await loginToken('admin@test.com', 'Password1');
});

after(async () => {
  await prisma.$disconnect();
});

describe('Tickets API', () => {
  it('creates a ticket', async () => {
    const res = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Cannot export invoices',
        description: 'Exporting an invoice to PDF produces a corrupted file every time.',
        category: 'BILLING',
        priority: 'HIGH',
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.ticket.status, 'OPEN');
    assert.equal(res.body.ticket.priority, 'HIGH');
    ticketId = res.body.ticket.id;
  });

  it('validates ticket payload', async () => {
    const res = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ title: 'Hi', description: 'too short' });

    assert.equal(res.status, 400);
  });

  it('requires authentication', async () => {
    const res = await request(app)
      .post('/api/tickets')
      .send({ title: 'No auth ticket', description: 'This should not be created at all.' });

    assert.equal(res.status, 401);
  });

  it('lists only own tickets for regular users', async () => {
    await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${otherUserToken}`)
      .send({
        title: 'Other person ticket',
        description: 'This belongs to another user and must stay hidden.',
      });

    const res = await request(app)
      .get('/api/tickets')
      .set('Authorization', `Bearer ${userToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.pagination.total, 1);
    assert.equal(res.body.tickets[0].title, 'Cannot export invoices');
  });

  it('admin sees all tickets', async () => {
    const res = await request(app)
      .get('/api/tickets')
      .set('Authorization', `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.pagination.total, 2);
  });

  it('filters by status and priority and searches', async () => {
    // Park the other user's ticket in CLOSED so status filtering is meaningful.
    const other = await prisma.ticket.findFirst({ where: { title: 'Other person ticket' } });
    await prisma.ticket.update({ where: { id: other.id }, data: { status: 'CLOSED' } });

    const byStatus = await request(app)
      .get('/api/tickets?status=OPEN')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(byStatus.body.pagination.total, 1);

    const byPriority = await request(app)
      .get('/api/tickets?priority=URGENT')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(byPriority.body.pagination.total, 0);

    const bySearch = await request(app)
      .get('/api/tickets?search=corrupted')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(bySearch.body.pagination.total, 1);
    assert.equal(bySearch.body.tickets[0].title, 'Cannot export invoices');

    const noMatch = await request(app)
      .get('/api/tickets?search=nonexistent-needle')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(noMatch.body.pagination.total, 0);
  });

  it('paginates results', async () => {
    const res = await request(app)
      .get('/api/tickets?page=1&limit=1')
      .set('Authorization', `Bearer ${adminToken}`);

    assert.equal(res.body.tickets.length, 1);
    assert.equal(res.body.pagination.totalPages, 2);
  });

  it('author can update own ticket', async () => {
    const res = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ title: 'Cannot export invoices (updated)' });

    assert.equal(res.status, 200);
    assert.equal(res.body.ticket.title, 'Cannot export invoices (updated)');
  });

  it('user cannot change priority', async () => {
    const res = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ priority: 'URGENT' });

    assert.equal(res.status, 403);
  });

  it('admin can change priority via PATCH', async () => {
    const res = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priority: 'URGENT' });

    assert.equal(res.status, 200);
    assert.equal(res.body.ticket.priority, 'URGENT');
  });

  it('another user cannot view or modify a foreign ticket', async () => {
    const view = await request(app)
      .get(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${otherUserToken}`);
    assert.equal(view.status, 403);

    const edit = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${otherUserToken}`)
      .send({ title: 'Hijacked title here' });
    assert.equal(edit.status, 404);

    const del = await request(app)
      .delete(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${otherUserToken}`);
    assert.equal(del.status, 404);
  });

  it('user cannot change status (admin-only endpoint)', async () => {
    const res = await request(app)
      .patch(`/api/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ status: 'RESOLVED' });

    assert.equal(res.status, 403);
  });

  it('admin changes status and triggers resolved event', async () => {
    const res = await request(app)
      .patch(`/api/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'RESOLVED' });

    assert.equal(res.status, 200);
    assert.equal(res.body.ticket.status, 'RESOLVED');

    // Event listeners run asynchronously (setImmediate) — give them a tick.
    await new Promise((r) => setTimeout(r, 150));

    const logs = await prisma.activityLog.findMany({ where: { ticketId } });
    assert.ok(logs.some((l) => l.type === 'STATUS_CHANGED'));
    assert.ok(logs.some((l) => l.type === 'TICKET_RESOLVED'));

    const notifications = await prisma.notification.findMany({
      where: { ticketId, type: 'TICKET_RESOLVED' },
    });
    assert.equal(notifications.length, 1);
  });

  it('author can delete own ticket', async () => {
    const created = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Ticket to be deleted',
        description: 'This ticket exists only to verify deletion works.',
      });

    const res = await request(app)
      .delete(`/api/tickets/${created.body.ticket.id}`)
      .set('Authorization', `Bearer ${userToken}`);

    assert.equal(res.status, 200);

    const gone = await prisma.ticket.findUnique({ where: { id: created.body.ticket.id } });
    assert.equal(gone, null);
  });
});
