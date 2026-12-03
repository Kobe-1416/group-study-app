import { createMessageSchema, listMessagesQuerySchema } from './messages.schema.js';
import { postMessage, getMessages } from './messages.service.js';
import { emitMessage } from '../../socket.js';

export async function createMessage(req, res, next) {
  const v = createMessageSchema.safeParse(req.body);
  if (!v.success) {
    return res.status(400).json({ error: 'Invalid message', details: v.error.issues });
  }
  try {
    const result = await postMessage(req.params.sessionId, req.user.id, v.data);

    if (result.status === 'not_found') {
      return res.status(404).json({ error: 'Session not found' });
    }
    if (result.status === 'not_participating') {
      return res.status(403).json({ error: 'You are not currently participating in this session' });
    }
    if (result.status === 'document_not_attached') {
      return res.status(404).json({ error: 'Document not attached to this session' });
    }
    if (result.status === 'parent_not_found') {
      return res.status(404).json({ error: 'Question not found in this session' });
    }
    if (result.status === 'parent_not_question') {
      return res.status(400).json({ error: 'Replies must target a question' });
    }

  const message = { ...result.message, author_name: req.user.display_name };
  emitMessage(req.params.sessionId, message);
  return res.status(201).json({ message });
  } catch (error) {
    if (error.code === '22P02') return res.status(400).json({ error: 'Invalid session ID' });
    next(error);
  }
}

export async function listMessages(req, res, next) {
  const v = listMessagesQuerySchema.safeParse(req.query);
  if (!v.success) {
    return res.status(400).json({ error: 'Invalid query', details: v.error.issues });
  }
  try {
    const result = await getMessages(
      req.params.sessionId,
      req.user.id,
      v.data.limit,
      v.data.before
    );
    if (result.status === 'not_found') {
      return res.status(404).json({ error: 'Session not found' });
    }
    if (result.status === 'invalid_cursor') {
      return res.status(400).json({ error: 'Invalid cursor' });
    }
    return res.status(200).json({
      messages: result.messages,
      nextCursor: result.nextCursor,
    });
  } catch (error) {
    if (error.code === '22P02') return res.status(400).json({ error: 'Invalid session ID' });
    next(error);
  }
}