import type { Request, Response, NextFunction } from 'express';
import { FileUploadValidator, UploadedFile } from './file-upload.js';
import { formatErrorForLog } from './log-sanitizer.js';

/**
 * Express middleware for parsing multipart/form-data with file upload validation
 * 
 * Usage:
 *   app.post('/upload', fileUploadMiddleware({ maxFiles: 5, maxTotalSize: 20 * 1024 * 1024 }), handler)
 */
export function fileUploadMiddleware(options: {
  /** Maximum number of files per request (default: 10) */
  maxFiles?: number;
  /** Maximum total size of all files in bytes (default: 50MB) */
  maxTotalSize?: number;
  /** Field name for files (default: 'files') */
  fieldName?: string;
  /** Custom validator instance */
  validator?: FileUploadValidator;
  /** Skip validation (not recommended for production) */
  skipValidation?: boolean;
} = {}) {
  const {
    maxFiles = 10,
    maxTotalSize = 50 * 1024 * 1024,
    fieldName = 'files',
    validator = new FileUploadValidator(),
    skipValidation = false,
  } = options;

  return async (req: Request, res: Response, next: NextFunction) => {
    const contentType = req.headers['content-type'] || '';
    
    // Only handle multipart/form-data
    if (!contentType.includes('multipart/form-data')) {
      return next();
    }

    try {
      // Read raw body
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string));
      }
      const rawBody = Buffer.concat(chunks);

      // Parse multipart form data
      const formData = await parseMultipartFormData(rawBody, contentType);
      
      // Extract files
      const files: UploadedFile[] = [];
      for (const [key, value] of formData.entries()) {
        if (key === fieldName && value instanceof File) {
          files.push({
            fieldname: key,
            originalname: value.name,
            encoding: '7bit',
            mimetype: value.type,
            buffer: Buffer.from(await value.arrayBuffer()),
            size: value.size,
          });
        }
      }

      // Check file count
      if (files.length > maxFiles) {
        return res.status(400).json({
          error: 'Too many files',
          message: `Maximum ${maxFiles} files allowed, received ${files.length}`,
        });
      }

      // Check total size
      const totalSize = files.reduce((sum, f) => sum + f.size, 0);
      if (totalSize > maxTotalSize) {
        return res.status(400).json({
          error: 'Total upload size exceeded',
          message: `Total size ${formatBytes(totalSize)} exceeds limit of ${formatBytes(maxTotalSize)}`,
        });
      }

      // Validate files
      if (!skipValidation && files.length > 0) {
        const { valid, errors } = await validator.validateAll(files);
        
        if (errors.length > 0) {
          return res.status(400).json({
            error: 'File validation failed',
            errors,
          });
        }

        // Replace with validated files (buffers intact)
        (req as any).files = valid;
        (req as any).file = valid[0]; // Single file convenience
      }

      // Store non-file fields in body
      const body: Record<string, unknown> = {};
      for (const [key, value] of formData.entries()) {
        if (!(value instanceof File)) {
          if (body[key] !== undefined) {
            body[key] = Array.isArray(body[key]) ? [...body[key], value] : [body[key], value];
          } else {
            body[key] = value;
          }
        }
      }
      req.body = body;

      next();
    } catch (error) {
      console.error('File upload middleware error:', formatErrorForLog(error));
      return res.status(400).json({
        error: 'Upload failed',
        message: error instanceof Error ? error.message : 'Invalid multipart data',
      });
    }
  };
}

/** Parses multipart/form-data using the standard FormData API */
async function parseMultipartFormData(
  raw: Buffer,
  contentType: string,
): Promise<FormData> {
  const request = new Request('http://localhost', {
    method: 'POST',
    headers: { 'content-type': contentType },
    body: new Uint8Array(raw),
  });
  return request.formData();
}

/** Formats bytes to human-readable string */
function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)}GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${bytes}B`;
}