import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { Events } from '../../lib/eventBus.js';
import { emit } from '../../events/listeners/index.js';

const TICKET_INCLUDE = {
  author: { select: { id: true, name: true, email: true, role: true } },
  _count: { select: { comments: true } },
};

function assertCanView(user, ticket) {
  if (user.role === 'ADMIN' || ticket.authorId === user.id) return;
  throw new ApiError(403, 'You do not have access to this ticket');
}

function assertCanModify(user, ticket) {
  if (user.role === 'ADMIN' || ticket.authorId === user.id) return;
  // 404 avoids leaking the existence of other users' tickets.
  throw new ApiError(404, 'Ticket not found');
}

export async function createTicket({ actor, data }) {
  const ticket = await prisma.ticket.create({
    data: {
      title: data.title,
      description: data.description,
      category: data.category,
      priority: data.priority,
      authorId: actor.id,
    },
    include: TICKET_INCLUDE,
  });

  emit(Events.TICKET_CREATED, { ticket, actorId: actor.id });
  return ticket;
}

export async function listTickets({ actor, query }) {
  const { page, limit, status, priority, category, search, sortBy, sortOrder } = query;

  const where = {};
  if (actor.role !== 'ADMIN') {
    where.authorId = actor.id;
  }
  if (status) where.status = status;
  if (priority) where.priority = priority;
  if (category) where.category = category;
  if (search) {
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [total, tickets] = await Promise.all([
    prisma.ticket.count({ where }),
    prisma.ticket.findMany({
      where,
      include: TICKET_INCLUDE,
      orderBy: { [sortBy]: sortOrder },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return {
    tickets,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getTicketById({ actor, ticketId }) {
  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: {
      ...TICKET_INCLUDE,
      comments: {
        include: { author: { select: { id: true, name: true, role: true } } },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  if (!ticket) {
    throw new ApiError(404, 'Ticket not found');
  }
  assertCanView(actor, ticket);
  return ticket;
}

export async function updateTicket({ actor, ticketId, data }) {
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) {
    throw new ApiError(404, 'Ticket not found');
  }
  assertCanModify(actor, ticket);

  // Users cannot change priority (admin-controlled field).
  if (actor.role !== 'ADMIN' && data.priority && data.priority !== ticket.priority) {
    throw new ApiError(403, 'Only administrators can change ticket priority');
  }

  const changes = {};
  for (const field of ['title', 'description', 'category', 'priority']) {
    if (data[field] !== undefined && data[field] !== ticket[field]) {
      changes[field] = data[field];
    }
  }

  const updated = await prisma.ticket.update({
    where: { id: ticketId },
    data,
    include: TICKET_INCLUDE,
  });

  if (Object.keys(changes).length > 0) {
    emit(Events.TICKET_UPDATED, { ticket: updated, actorId: actor.id, changes });
  }
  return updated;
}

export async function updateTicketStatus({ actor, ticketId, status }) {
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) {
    throw new ApiError(404, 'Ticket not found');
  }

  if (ticket.status === status) {
    return ticket;
  }

  const updated = await prisma.ticket.update({
    where: { id: ticketId },
    data: { status },
    include: TICKET_INCLUDE,
  });

  emit(Events.STATUS_CHANGED, { ticket: updated, actorId: actor.id, previousStatus: ticket.status });
  if (status === 'RESOLVED') {
    emit(Events.TICKET_RESOLVED, { ticket: updated, actorId: actor.id });
  }
  return updated;
}

export async function deleteTicket({ actor, ticketId }) {
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) {
    throw new ApiError(404, 'Ticket not found');
  }
  assertCanModify(actor, ticket);

  await prisma.ticket.delete({ where: { id: ticketId } });
  return { id: ticketId };
}
