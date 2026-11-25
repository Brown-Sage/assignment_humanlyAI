import { Router } from 'express';
import { listComments, addComment } from './comment.service.js';
import { createCommentSchema } from './comment.schema.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';

const commentRouter = Router();
commentRouter.use(requireAuth);

commentRouter.get('/:id/comments', async (req, res, next) => {
  try {
    const comments = await listComments({ actor: req.user, ticketId: req.params.id });
    res.json({ comments });
  } catch (err) {
    next(err);
  }
});

commentRouter.post('/:id/comments', validate(createCommentSchema), async (req, res, next) => {
  try {
    const comment = await addComment({
      actor: req.user,
      ticketId: req.params.id,
      body: req.body.body,
    });
    res.status(201).json({ comment });
  } catch (err) {
    next(err);
  }
});

export default commentRouter;
