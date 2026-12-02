import { Router } from 'express';

import { requireAuth } from '../../middleware/requireAuth.js';
import { requireGroupMember } from '../../middleware/requireGroupMember.js';
import { attachToSession,
        listBySession,
        detachFromSession,
 } from '../documents/documents.controller.js';


import {
  createSession,
  listSessions,
  joinSession,
  leaveSession,
  listParticipants,
  endSession,
} from './sessions.controller.js';

const router = Router();

router.use(requireAuth);

// Sessions within a group
router.post(
  '/groups/:groupId/sessions',
  requireGroupMember,
  createSession
);

router.get(
  '/groups/:groupId/sessions',
  requireGroupMember,
  listSessions
);

// Individual session operations
router.post('/sessions/:sessionId/join', joinSession);

router.post('/sessions/:sessionId/leave', leaveSession);

router.get('/sessions/:sessionId/participants', listParticipants);

router.post('/sessions/:sessionId/end', endSession);

router.post(
  '/sessions/:sessionId/documents/:documentId',
  attachToSession
);

router.get('/sessions/:sessionId/documents', listBySession);

router.delete(
  '/sessions/:sessionId/documents/:documentId',
  detachFromSession
);

export default router;