import { uploadDocumentSchema } from './documents.schema.js';
import { attachDocumentToSession,
        listSessionDocuments,
        detachDocumentFromSession,
        createDocument, 
        getDocumentForDownload
 } from './documents.service.js';
import { getPath } from '../../storage.js';
import { emitDocumentUpdate } from '../../socket.js';
import { emitDocumentUploaded } from '../../socket.js';

export async function uploadDocument(req, res, next) {
  const validation = uploadDocumentSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      error: 'Invalid document data',
      details: validation.error.issues,
    });
  }

  try {
    const document = await createDocument({
      groupId: req.params.groupId,
      userId: req.user.id,
      title: validation.data.title,
      originalFilename: req.file.originalname,
      fileSizeBytes: req.file.size,
      fileBuffer: req.file.buffer,
    });

    const withUploader = { ...document, uploaded_by_name: req.user.display_name };
    emitDocumentUploaded(req.params.groupId, withUploader);
    return res.status(201).json({ message: 'Document uploaded successfully', document });
  } catch (error) {
    next(error);
  }
}

export async function downloadDocument(req, res, next) {
  try {
    const document = await getDocumentForDownload(
      req.params.documentId,
      req.user.id
    );

    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const filePath = getPath(document.storage_key);

    res.setHeader('Content-Type', document.mime_type);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(document.original_filename)}"`
    );

    return res.sendFile(filePath, (err) => {
      if (err) next(err);
    });
  } catch (error) {
    if (error.code === '22P02') {
      return res.status(400).json({ error: 'Invalid document ID' });
    }
    next(error);
  }
}

import { listGroupDocuments } from './documents.service.js';

export async function listByGroup(req, res, next) {
  try {
    const documents = await listGroupDocuments(req.params.groupId);
    return res.status(200).json({ documents });
  } catch (error) {
    if (error.code === '22P02') {
      return res.status(400).json({ error: 'Invalid group ID' });
    }
    next(error);
  }
}

export async function attachToSession(req, res, next) {
  try {
    const result = await attachDocumentToSession(
      req.params.sessionId,
      req.params.documentId,
      req.user.id
    );

    if (result.status === 'not_found') {
      return res.status(404).json({ error: 'Session or document not found' });
    }
    if (result.status === 'forbidden') {
      return res.status(403).json({ error: 'Not a member of this group' });
    }
    if (result.status === 'already_attached') {
      return res.status(409).json({ error: 'Document already attached to session' });
    }

    emitDocumentUpdate(req.params.sessionId, { documentId: req.params.documentId, action: 'attached' });

    return res.status(201).json({
      message: 'Document attached to session',
      link: result.link,
    });
  } catch (error) {
    if (error.code === '22P02') {
      return res.status(400).json({ error: 'Invalid ID' });
    }
    next(error);
  }
}

export async function listBySession(req, res, next) {
  try {
    const result = await listSessionDocuments(req.params.sessionId, req.user.id);
    if (result.status === 'not_found') {
      return res.status(404).json({ error: 'Session not found' });
    }
    return res.status(200).json({ documents: result.documents });
  } catch (error) {
    if (error.code === '22P02') {
      return res.status(400).json({ error: 'Invalid session ID' });
    }
    next(error);
  }
}

export async function detachFromSession(req, res, next) {
  try {
    const result = await detachDocumentFromSession(
      req.params.sessionId,
      req.params.documentId,
      req.user.id
    );
    if (result.status === 'not_found') {
      return res.status(404).json({ error: 'Session not found' });
    }
    if (result.status === 'not_attached') {
      return res.status(404).json({ error: 'Document not attached to session' });
    }
    emitDocumentUpdate(req.params.sessionId, { documentId: req.params.documentId, action: 'detached' });
    return res.status(200).json({ message: 'Document detached from session' });
  } catch (error) {
    if (error.code === '22P02') {
      return res.status(400).json({ error: 'Invalid ID' });
    }
    next(error);
  }
}