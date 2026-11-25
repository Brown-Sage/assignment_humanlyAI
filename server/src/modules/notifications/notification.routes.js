import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/auth.js';
import { listTicketsSchema } from '../tickets/ticket.schema.js';
import { validate } from '../../middleware/validate.js';

const notificationRouter = Router();
notificationRouter.use(requireAuth);

notificationRouter.get('/', validate(listTicketsSchema.pick({ page: true, limit: true }), 'query'), async (req, res, next) => {
  try {
    const { page, limit } = req.query;
    const where = { userId: req.user.id };

    const [total, unreadCount, notifications] = await Promise.all([
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { ...where, isRead: false } }),
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { ticket: { select: { id: true, title: true } } },
      }),
    ]);

    res.json({
      notifications,
      unreadCount,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    next(err);
  }
});

notificationRouter.patch('/read-all', async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user.id, isRead: false },
      data: { isRead: true },
    });
    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
});

notificationRouter.patch('/:id/read', async (req, res, next) => {
  try {
    const notification = await prisma.notification.findUnique({
      where: { id: req.params.id },
    });
    if (!notification || notification.userId !== req.user.id) {
      throw new ApiError(404, 'Notification not found');
    }
    await prisma.notification.update({
      where: { id: notification.id },
      data: { isRead: true },
    });
    res.json({ message: 'Notification marked as read' });
  } catch (err) {
    next(err);
  }
});

export default notificationRouter;
