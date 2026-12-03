import { updateProgressSchema } from './progress.schema.js';
import {
  upsertProgress, getMyProgress, getAllProgress,
} from './progress.service.js';
import { emitProgress } from '../../socket.js';

function handleAccessError(res, status) {
  if (status === 'not_found') {
    return res.status(404).json({ error: 'Session not found or not accessible' });
  }
  if (status === 'document_not_attached') {
    return res.status(404).json({ error: 'Document not attached to this session' });
  }
  return null;
}

export async function getProgress(req, res, next) {
  try {
    const result = await getMyProgress(
      req.params.sessionId,
      req.params.documentId,
      req.user.id
    );

    const handled = handleAccessError(res, result.status);
    if (handled) return handled;

    return res.status(200).json({ progress: result.progress });
  } catch (error) {
    if (error.code === '22P02') return res.status(400).json({ error: 'Invalid ID' });
    next(error);
  }
}

export async function updateProgress(req, res, next) {
  const validation = updateProgressSchema.safeParse(req.body);
  if (!validation.success) {
    return res.status(400).json({
      error: 'Invalid progress data',
      details: validation.error.issues,
    });
  }

  try {
    const result = await upsertProgress(
      req.params.sessionId,
      req.params.documentId,
      req.user.id,
      validation.data.currentPage
    );

    const handled = handleAccessError(res, result.status);
    if (handled) return handled;
    if (result.status === 'not_participating') {
      return res.status(403).json({ error: 'Not currently participating in this session' });
    }
    if (result.status === 'page_out_of_range') {
      return res.status(400).json({ error: 'Page number exceeds document length' });
    }

    emitProgress(req.params.sessionId, {
      documentId: req.params.documentId,
      userId: req.user.id,
      progress: { ...result.progress, display_name: req.user.display_name },
    });
    return res.status(200).json({ progress: result.progress });
  } catch (error) {
    if (error.code === '22P02') return res.status(400).json({ error: 'Invalid ID' });
    next(error);
  }
}

export async function listAllProgress(req, res, next) {
  try {
    const result = await getAllProgress(
      req.params.sessionId,
      req.params.documentId,
      req.user.id
    );

    const handled = handleAccessError(res, result.status);
    if (handled) return handled;

    return res.status(200).json({ progress: result.progress });
  } catch (error) {
    if (error.code === '22P02') return res.status(400).json({ error: 'Invalid ID' });
    next(error);
  }
}