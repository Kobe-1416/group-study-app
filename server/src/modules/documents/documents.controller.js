import { uploadDocumentSchema } from './documents.schema.js';
import { createDocument } from './documents.service.js';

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

    return res.status(201).json({
      message: 'Document uploaded successfully',
      document,
    });
  } catch (error) {
    next(error);
  }
}