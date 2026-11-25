import { Router } from 'express';
import {
  createTicket,
  listTickets,
  getTicketById,
  updateTicket,
  updateTicketStatus,
  deleteTicket,
} from './ticket.service.js';
import {
  createTicketSchema,
  updateTicketSchema,
  updateStatusSchema,
  listTicketsSchema,
} from './ticket.schema.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';

const ticketRouter = Router();
ticketRouter.use(requireAuth);

ticketRouter.get('/', validate(listTicketsSchema, 'query'), async (req, res, next) => {
  try {
    const result = await listTickets({ actor: req.user, query: req.query });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

ticketRouter.get('/:id', async (req, res, next) => {
  try {
    const ticket = await getTicketById({ actor: req.user, ticketId: req.params.id });
    res.json({ ticket });
  } catch (err) {
    next(err);
  }
});

ticketRouter.post('/', validate(createTicketSchema), async (req, res, next) => {
  try {
    const ticket = await createTicket({ actor: req.user, data: req.body });
    res.status(201).json({ ticket });
  } catch (err) {
    next(err);
  }
});

ticketRouter.patch('/:id', validate(updateTicketSchema), async (req, res, next) => {
  try {
    const ticket = await updateTicket({ actor: req.user, ticketId: req.params.id, data: req.body });
    res.json({ ticket });
  } catch (err) {
    next(err);
  }
});

ticketRouter.patch('/:id/status', requireRole('ADMIN'), validate(updateStatusSchema), async (req, res, next) => {
  try {
    const ticket = await updateTicketStatus({
      actor: req.user,
      ticketId: req.params.id,
      status: req.body.status,
    });
    res.json({ ticket });
  } catch (err) {
    next(err);
  }
});

ticketRouter.delete('/:id', async (req, res, next) => {
  try {
    const result = await deleteTicket({ actor: req.user, ticketId: req.params.id });
    res.json({ message: 'Ticket deleted', id: result.id });
  } catch (err) {
    next(err);
  }
});

export default ticketRouter;
