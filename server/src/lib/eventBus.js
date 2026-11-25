import { EventEmitter } from 'node:events';

export const Events = Object.freeze({
  TICKET_CREATED: 'ticket.created',
  TICKET_UPDATED: 'ticket.updated',
  STATUS_CHANGED: 'ticket.status_changed',
  TICKET_RESOLVED: 'ticket.resolved',
  COMMENT_ADDED: 'comment.added',
});

class EventBus extends EventEmitter {}

export const eventBus = new EventBus();
eventBus.setMaxListeners(20);
