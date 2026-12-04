import {
  createSessionSchema,
  sessionIdSchema,
} from './sessions.schema.js';

import {
  createStudySession,
  getGroupSessions,
  joinStudySession,
  leaveStudySession,
  getSessionParticipants,
  endStudySession,
} from './sessions.service.js';

import { kickUser, endRoom, emitParticipantUpdate, emitSessionCreated } from '../../socket.js';

// CREATE
export async function createSession(req, res, next) {
  const parsed = createSessionSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid session data',
      details: parsed.error.issues,
    });
  }

  try {
    const result = await createStudySession(
      req.params.groupId,
      req.user.id,
      parsed.data.title
    );

    if (result.status === 'not_found') {
      return res.status(404).json({ error: 'Group not found' });
    }

    emitSessionCreated(req.params.groupId, { ...result.session, active_participants: 1 });

    return res.status(201).json({
      message: 'Session created successfully',
      session: result.session,
    });
  } catch (error) {
    next(error);
  }
}

// LIST
export async function listSessions(req, res, next) {
  try {
    const sessions = await getGroupSessions(req.params.groupId);
    return res.status(200).json({ sessions });
  } catch (error) {
    next(error);
  }
}

// JOIN
export async function joinSession(req, res, next) {
  const parsed = sessionIdSchema.safeParse(req.params.sessionId);

  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid session ID' });
  }

  try {
    const result = await joinStudySession(parsed.data, req.user.id);

    if (result.status === 'not_found') {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (result.status === 'ended') {
      return res.status(409).json({ error: 'Session has ended' });
    }

    if (result.status === 'already_joined') {
      return res.status(409).json({
        error: 'Already participating in this session',
      });
    }

    emitParticipantUpdate(parsed.data, result.groupId, { userId: req.user.id, action: 'joined' });
    return res.status(201).json({
      message: 'Joined session successfully',
      participant: result.participant,
    });
  } catch (error) {
    next(error);
  }
}

// LEAVE
export async function leaveSession(req, res, next) {
  const parsed = sessionIdSchema.safeParse(req.params.sessionId);

  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid session ID' });
  }

  try {
    const result = await leaveStudySession(parsed.data, req.user.id);

    if (result.status === 'not_found') {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (result.status === 'not_joined') {
      return res.status(409).json({
        error: 'You are not currently participating',
      });
    }

    emitParticipantUpdate(parsed.data, result.groupId, { userId: req.user.id, action: 'left' });
    kickUser(parsed.data, req.user.id);

    return res.status(200).json({
      message: 'Left session successfully',
    });
  } catch (error) {
    next(error);
  }
}

// PARTICIPANTS
export async function listParticipants(req, res, next) {
  const parsed = sessionIdSchema.safeParse(req.params.sessionId);

  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid session ID' });
  }

  try {
    const participants = await getSessionParticipants(
      parsed.data,
      req.user.id
    );

    if (participants === null) {
      return res.status(404).json({ error: 'Session not found' });
    }

    return res.status(200).json({ participants });
  } catch (error) {
    next(error);
  }
}

// END
export async function endSession(req, res, next) {
  const parsed = sessionIdSchema.safeParse(
    req.params.sessionId
  );

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid session ID',
    });
  }

  try {
    const result = await endStudySession(
      parsed.data,
      req.user.id
    );

    if (result.status === 'not_found') {
      return res.status(404).json({
        error: 'Session not found',
      });
    }

    if (result.status === 'forbidden') {
      return res.status(403).json({
        error: 'Not authorized to end this session',
      });
    }

    if (result.status === 'already_ended') {
      return res.status(409).json({
        error: 'Session has already ended',
      });
    }

    endRoom(parsed.data, result.groupId);

    return res.status(200).json({
      message: 'Session ended successfully',
      session: result.session,
    });

  } catch (error) {
    next(error);
  }
}