import multer from 'multer';

const MAX_FILE_SIZE = 20 * 1024 * 1024;

export const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'application/pdf') {
      return cb(new Error('Only PDF files are allowed'));
    }
    cb(null, true);
  },
}).single('file');

export function sniffPdf(req, res, next) {
  if (!req.file || !req.file.buffer) {
    return res.status(400).json({ error: 'PDF file is required' });
  }
  const head = req.file.buffer.subarray(0, 5).toString('latin1');
  if (head !== '%PDF-') {
    return res.status(400).json({ error: 'File is not a valid PDF' });
  }
  next();
}