import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { downloadDocument } from './documents.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/:documentId/file', downloadDocument);

export default router;