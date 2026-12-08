import type { Request as ExpressRequest } from 'express';

/**
 * Reads the still-unparsed request body. Multipart uploads skip Express's
 * body parser, so the stream is intact and this returns the raw bytes.
 */
export async function readRawBody(req: ExpressRequest): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string));
  }
  return Buffer.concat(chunks);
}

/** Parses a multipart/form-data body with the platform's FormData support. */
export async function parseFormData(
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

function headerValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Origin of the client-facing request. The Next.js proxy forwards the
 * browser's host and protocol in `x-forwarded-*`, so checkout redirect URLs
 * and the contact form's same-origin check keep pointing at the frontend
 * origin instead of `localhost:3001`.
 */
export function getRequestOrigin(req: ExpressRequest): string {
  const host =
    headerValue(req.headers['x-forwarded-host']) ??
    headerValue(req.headers.host) ??
    'localhost';
  const proto =
    headerValue(req.headers['x-forwarded-proto']) ?? req.protocol ?? 'http';
  return `${proto}://${host}`;
}
