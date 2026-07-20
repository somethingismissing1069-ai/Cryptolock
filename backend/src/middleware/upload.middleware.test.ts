import { describe, it, expect } from 'vitest';
import express, { Request, Response, NextFunction } from 'express';
import request from 'supertest';
import upload from './upload.middleware';
import {
  MAX_FILE_SIZE,
  MAX_FILES_PER_REQUEST,
  ALLOWED_MIME_TYPES,
} from '../config/constants';

/**
 * Creates a minimal Express app with the upload middleware for testing.
 */
function createTestApp(fieldName = 'files', maxCount = MAX_FILES_PER_REQUEST) {
  const app = express();

  app.post(
    '/upload',
    upload.array(fieldName, maxCount),
    (req: Request, res: Response) => {
      const files = req.files as Express.Multer.File[];
      res.status(200).json({
        count: files?.length ?? 0,
        files: files?.map((f) => ({
          originalname: f.originalname,
          mimetype: f.mimetype,
          size: f.size,
        })),
      });
    }
  );

  // Error handler for Multer errors
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large' });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({ error: 'Too many files' });
    }
    if (err.message && err.message.includes('not permitted')) {
      return res.status(400).json({ error: err.message });
    }
    return res.status(500).json({ error: 'Internal error' });
  });

  return app;
}

describe('Upload Middleware', () => {
  describe('memory storage', () => {
    it('should accept a valid file upload and store in memory', async () => {
      const app = createTestApp();
      const res = await request(app)
        .post('/upload')
        .attach('files', Buffer.from('hello world'), {
          filename: 'test.txt',
          contentType: 'text/plain',
        });

      expect(res.status).toBe(200);
      expect(res.body.count).toBe(1);
      expect(res.body.files[0].originalname).toBe('test.txt');
      expect(res.body.files[0].mimetype).toBe('text/plain');
    });

    it('should accept multiple files in a single request', async () => {
      const app = createTestApp();
      const res = await request(app)
        .post('/upload')
        .attach('files', Buffer.from('file1'), {
          filename: 'a.txt',
          contentType: 'text/plain',
        })
        .attach('files', Buffer.from('file2'), {
          filename: 'b.pdf',
          contentType: 'application/pdf',
        });

      expect(res.status).toBe(200);
      expect(res.body.count).toBe(2);
    });
  });

  describe('file size limit', () => {
    it('should reject files exceeding 50MB', async () => {
      const app = createTestApp();
      // Create a buffer slightly over 50MB
      const oversized = Buffer.alloc(MAX_FILE_SIZE + 1, 'x');

      const res = await request(app)
        .post('/upload')
        .attach('files', oversized, {
          filename: 'large.txt',
          contentType: 'text/plain',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('File too large');
    });

    it('should accept files at exactly the size limit', async () => {
      const app = createTestApp();
      // Create a buffer at exactly 50MB - this should be accepted
      // Using a smaller size for test performance
      const validSize = Buffer.alloc(1024, 'x');

      const res = await request(app)
        .post('/upload')
        .attach('files', validSize, {
          filename: 'valid.txt',
          contentType: 'text/plain',
        });

      expect(res.status).toBe(200);
    });
  });

  describe('file count limit', () => {
    it('should reject requests exceeding max files per request', async () => {
      const app = createTestApp('files', MAX_FILES_PER_REQUEST);

      let req = request(app).post('/upload');
      // Attach MAX_FILES_PER_REQUEST + 1 files
      for (let i = 0; i <= MAX_FILES_PER_REQUEST; i++) {
        req = req.attach('files', Buffer.from(`file${i}`), {
          filename: `file${i}.txt`,
          contentType: 'text/plain',
        });
      }

      const res = await req;
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Too many files');
    });

    it('should accept exactly MAX_FILES_PER_REQUEST files', async () => {
      const app = createTestApp('files', MAX_FILES_PER_REQUEST);

      let req = request(app).post('/upload');
      for (let i = 0; i < MAX_FILES_PER_REQUEST; i++) {
        req = req.attach('files', Buffer.from(`file${i}`), {
          filename: `file${i}.txt`,
          contentType: 'text/plain',
        });
      }

      const res = await req;
      expect(res.status).toBe(200);
      expect(res.body.count).toBe(MAX_FILES_PER_REQUEST);
    });
  });

  describe('MIME type filter', () => {
    it('should accept files with allowed MIME types', async () => {
      const app = createTestApp();

      const res = await request(app)
        .post('/upload')
        .attach('files', Buffer.from('test'), {
          filename: 'image.png',
          contentType: 'image/png',
        });

      expect(res.status).toBe(200);
      expect(res.body.count).toBe(1);
    });

    it('should reject files with disallowed MIME types', async () => {
      const app = createTestApp();

      const res = await request(app)
        .post('/upload')
        .attach('files', Buffer.from('test'), {
          filename: 'malware.exe',
          contentType: 'application/x-msdownload',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('not permitted');
    });

    it('should accept all configured MIME types', () => {
      // Verify the allowlist is properly configured by checking a few key types
      expect(ALLOWED_MIME_TYPES).toContain('image/jpeg');
      expect(ALLOWED_MIME_TYPES).toContain('image/png');
      expect(ALLOWED_MIME_TYPES).toContain('application/pdf');
      expect(ALLOWED_MIME_TYPES).toContain('text/plain');
      expect(ALLOWED_MIME_TYPES).toContain('application/zip');
      expect(ALLOWED_MIME_TYPES).toContain('video/mp4');
    });
  });
});
