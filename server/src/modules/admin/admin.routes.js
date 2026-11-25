import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { listTicketsSchema } from '../tickets/ticket.schema.js';
import { validate } from '../../middleware/validate.js';

const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('ADMIN'));

adminRouter.get('/stats', async (req, res, next) => {
  try {
    const [total, byStatus, byPriority, byCategory, unresolved, last7Days] = await Promise.all([
      prisma.ticket.count(),
      prisma.ticket.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.ticket.groupBy({ by: ['priority'], _count: { _all: true } }),
      prisma.ticket.groupBy({ by: ['category'], _count: { _all: true } }),
      prisma.ticket.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      prisma.ticket.groupBy({
        by: ['status'],
        _count: { _all: true },
        where: { createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
      }),
    ]);

    const [totalUsers, totalComments, recentActivity] = await Promise.all([
      prisma.user.count(),
      prisma.comment.count(),
      prisma.activityLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: { actor: { select: { name: true } } },
      }),
    ]);

    const toMap = (groups, key) =>
      Object.fromEntries(groups.map((g) => [g[key], g._count._all]));

    res.json({
      totals: {
        tickets: total,
        users: totalUsers,
        comments: totalComments,
        unresolved,
      },
      byStatus: toMap(byStatus, 'status'),
      byPriority: toMap(byPriority, 'priority'),
      byCategory: toMap(byCategory, 'category'),
      last7Days: toMap(last7Days, 'status'),
      recentActivity,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get(
  '/activity-logs',
  validate(listTicketsSchema.pick({ page: true, limit: true }), 'query'),
  async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const where = {};
      const { type } = req.query;
      if (type) where.type = type;

      const [total, logs] = await Promise.all([
        prisma.activityLog.count({ where }),
        prisma.activityLog.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            actor: { select: { name: true, role: true } },
            ticket: { select: { id: true, title: true } },
          },
        }),
      ]);

      res.json({
        logs,
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default adminRouter;
