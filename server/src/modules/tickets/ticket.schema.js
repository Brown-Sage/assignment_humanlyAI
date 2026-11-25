import { z } from 'zod';

export const TICKET_CATEGORIES = ['BILLING', 'TECHNICAL', 'ACCOUNT', 'FEATURE_REQUEST', 'OTHER'];
export const TICKET_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
export const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];

export const createTicketSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(150),
  description: z.string().trim().min(20, 'Description must be at least 20 characters').max(5000),
  category: z.enum(TICKET_CATEGORIES).default('OTHER'),
  priority: z.enum(TICKET_PRIORITIES).default('MEDIUM'),
});

// Users may edit title/description/category; priority edits are admin-only.
export const updateTicketSchema = z
  .object({
    title: z.string().trim().min(5, 'Title must be at least 5 characters').max(150).optional(),
    description: z.string().trim().min(20, 'Description must be at least 20 characters').max(5000).optional(),
    category: z.enum(TICKET_CATEGORIES).optional(),
    priority: z.enum(TICKET_PRIORITIES).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

export const updateStatusSchema = z.object({
  status: z.enum(TICKET_STATUSES),
});

const sortableFields = ['createdAt', 'updatedAt', 'title', 'priority', 'status'];

export const listTicketsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  category: z.enum(TICKET_CATEGORIES).optional(),
  search: z.string().trim().max(200).optional(),
  sortBy: z.enum(sortableFields).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});
