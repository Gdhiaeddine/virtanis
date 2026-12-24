import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { readJsonFile, writeJsonFile, DATA_DIR } from '../common/json-file.js';
import path from 'node:path';
import fs from 'node:fs';

/**
 * NestJS interceptor for multipart file uploads.
 * Wraps the Express file-upload-middleware for use in NestJS controllers.
 * Parses multipart/form-data and populates req.files and req.body.
 */
@Injectable()
export class FileUploadInterceptor implements NestInterceptor {
  constructor(
    private readonly options: {
      fieldName?: string;
      maxFiles?: number;
      maxTotalSize?: number;
    } = {},
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const ctx = context.switchToHttp();
    const req = ctx.getRequest();
    const res = ctx.getResponse();

    // Store the original send to intercept
    const originalSend = res.send.bind(res);

    return new Observable((subscriber) => {
      // Read the raw body
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', async () => {
        try {
          const rawBody = Buffer.concat(chunks);
          const contentType = req.headers['content-type'] || '';

          if (!contentType.includes('multipart/form-data')) {
            // Not multipart, pass through
            req.body = {};
            req.files = [];
            return subscriber.next(await next.handle());
          }

          // Parse multipart form data using the FormData API
          const request = new Request('http://localhost', {
            method: 'POST',
            headers: { 'content-type': contentType },
            body: new Uint8Array(rawBody),
          });
          const formData = await request.formData();

          const files: any[] = [];
          const body: Record<string, unknown> = {};

          const fieldName = this.options.fieldName || 'files';
          const maxFiles = this.options.maxFiles || 10;
          const maxTotalSize = this.options.maxTotalSize || 50 * 1024 * 1024;

          for (const [key, value] of formData.entries()) {
            if (value instanceof File) {
              files.push({
                fieldname: key,
                originalname: value.name,
                encoding: '7bit',
                mimetype: value.type,
                buffer: Buffer.from(await value.arrayBuffer()),
                size: value.size,
              });
            } else {
              if (body[key] !== undefined) {
                body[key] = Array.isArray(body[key])
                  ? [...body[key], value]
                  : [body[key], value];
              } else {
                body[key] = value;
              }
            }
          }

          // Validate file count
          if (files.length > maxFiles) {
            res.status(400).json({
              error: 'Too many files',
              message: `Maximum ${maxFiles} files allowed`,
            });
            return subscriber.complete();
          }

          // Validate total size
          const totalSize = files.reduce((sum, f) => sum + f.size, 0);
          if (totalSize > maxTotalSize) {
            res.status(400).json({
              error: 'Total size exceeded',
            });
            return subscriber.complete();
          }

          req.body = body;
          req.files = files;
          req.file = files[0];

          subscriber.next(await next.handle());
        } catch (err: any) {
          console.error('File upload interceptor error:', err);
          res.status(400).json({
            error: 'Upload failed',
            message: err instanceof Error ? err.message : 'Invalid multipart data',
          });
          return subscriber.complete();
        }
      });

      req.on('error', (err: any) => {
        console.error('Request read error:', err);
        res.status(400).json({ error: 'Failed to read request body' });
        return subscriber.complete();
      });
    });
  }
}
