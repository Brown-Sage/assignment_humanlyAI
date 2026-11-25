import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { Events } from '../../lib/eventBus.js';
import { emit } from '../../events/listeners/index.js';

async function getTicketOrThrow(ticketId) {
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) {
    throw new ApiError(404, 'Ticket not found');
  }
  return ticket;
}

export async function listComments({ actor, ticketId }) {
  const ticket = await getTicketOrThrow(ticketId);
  if (actor.role !== 'ADMIN' && ticket.authorId !== actor.id) {
    throw new ApiError(403, 'You do not have access to this ticket');
  }

  return prisma.comment.findMany({
    where: { ticketId },
    include: { author: { select: { id: true, name: true, role: true } } },
    orderBy: { createdAt: 'asc' },
  });
}

export async function addComment({ actor, ticketId, body }) {
  const ticket = await getTicketOrThrow(ticketId);
  if (actor.role !== 'ADMIN' && ticket.authorId !== actor.id) {
    throw new ApiError(403, 'You can only comment on your own tickets');
  }

  const comment = await prisma.comment.create({
    data: { body, ticketId, authorId: actor.id },
    include: { author: { select: { id: true, name: true, role: true } } },
  });

  emit(Events.COMMENT_ADDED, { comment, ticket, actorId: actor.id });
  return comment;
}
