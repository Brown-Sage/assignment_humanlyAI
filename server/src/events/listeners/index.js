import { prisma } from '../../lib/prisma.js';
import { eventBus, Events } from '../../lib/eventBus.js';

function emit(eventName, payload) {
  setImmediate(() => eventBus.emit(eventName, payload));
}

export { emit };

/**
 * Persists an ActivityLog entry for every domain event.
 * Runs fire-and-forget: logging failures must never break the request.
 */
async function logActivity({ type, ticketId, actorId, message, metadata }) {
  try {
    await prisma.activityLog.create({
      data: { type, ticketId: ticketId ?? null, actorId: actorId ?? null, message, metadata: metadata ?? null },
    });
  } catch (err) {
    console.error(`[activityLogger] failed to log ${type}:`, err.message);
  }
}

/**
 * Creates in-app notifications for the relevant parties:
 * - STATUS_CHANGED / TICKET_RESOLVED -> notify the ticket author
 * - COMMENT_ADDED                    -> notify the other party (author vs admins)
 */
async function createNotification({ type, ticketId, actorId, message, notifyUserId }) {
  if (!notifyUserId || notifyUserId === actorId) return;
  try {
    await prisma.notification.create({
      data: { userId: notifyUserId, ticketId: ticketId ?? null, type, message },
    });
  } catch (err) {
    console.error(`[notifications] failed for ${type}:`, err.message);
  }
}

async function notifyAdmins({ type, ticketId, actorId, message }) {
  try {
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
    for (const admin of admins) {
      await createNotification({ type, ticketId, actorId, message, notifyUserId: admin.id });
    }
  } catch (err) {
    console.error(`[notifications] failed to notify admins for ${type}:`, err.message);
  }
}

export function registerEventListeners() {
  eventBus.on(Events.TICKET_CREATED, ({ ticket, actorId }) => {
    logActivity({
      type: 'TICKET_CREATED',
      ticketId: ticket.id,
      actorId,
      message: `Ticket "${ticket.title}" created`,
      metadata: { priority: ticket.priority, category: ticket.category },
    });
    notifyAdmins({
      type: 'TICKET_CREATED',
      ticketId: ticket.id,
      actorId,
      message: `New ticket: "${ticket.title}"`,
    });
  });

  eventBus.on(Events.TICKET_UPDATED, ({ ticket, actorId, changes }) => {
    logActivity({
      type: 'TICKET_UPDATED',
      ticketId: ticket.id,
      actorId,
      message: `Ticket "${ticket.title}" updated (${Object.keys(changes).join(', ')})`,
      metadata: changes,
    });
  });

  eventBus.on(Events.STATUS_CHANGED, ({ ticket, actorId, previousStatus }) => {
    logActivity({
      type: 'STATUS_CHANGED',
      ticketId: ticket.id,
      actorId,
      message: `Ticket "${ticket.title}" status changed: ${previousStatus} -> ${ticket.status}`,
      metadata: { previousStatus, newStatus: ticket.status },
    });
    createNotification({
      type: 'STATUS_CHANGED',
      ticketId: ticket.id,
      actorId,
      message: `Your ticket "${ticket.title}" is now ${ticket.status.replace('_', ' ').toLowerCase()}`,
      notifyUserId: ticket.authorId,
    });
  });

  eventBus.on(Events.TICKET_RESOLVED, ({ ticket, actorId }) => {
    logActivity({
      type: 'TICKET_RESOLVED',
      ticketId: ticket.id,
      actorId,
      message: `Ticket "${ticket.title}" resolved`,
    });
    createNotification({
      type: 'TICKET_RESOLVED',
      ticketId: ticket.id,
      actorId,
      message: `Your ticket "${ticket.title}" has been resolved`,
      notifyUserId: ticket.authorId,
    });
  });

  eventBus.on(Events.COMMENT_ADDED, ({ comment, ticket, actorId }) => {
    logActivity({
      type: 'COMMENT_ADDED',
      ticketId: ticket.id,
      actorId,
      message: `New comment on "${ticket.title}"`,
      metadata: { commentId: comment.id },
    });
    // Notify the ticket author unless the author is the one commenting.
    createNotification({
      type: 'COMMENT_ADDED',
      ticketId: ticket.id,
      actorId,
      message: `New comment on your ticket "${ticket.title}"`,
      notifyUserId: ticket.authorId,
    });
    // When the author comments, admins get notified instead.
    if (actorId === ticket.authorId) {
      notifyAdmins({
        type: 'COMMENT_ADDED',
        ticketId: ticket.id,
        actorId,
        message: `New comment on ticket "${ticket.title}"`,
      });
    }
  });

  console.log('Event listeners registered');
}
