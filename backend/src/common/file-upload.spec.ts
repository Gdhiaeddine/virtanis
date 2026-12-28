import { describe, expect, it } from 'vitest';
import { FileUploadValidator, type UploadedFile } from './file-upload.js';

function makeFile(overrides: Partial<UploadedFile>): UploadedFile {
  const buf = overrides.buffer ?? Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return {
    fieldname: 'receipt',
    originalname: 'receipt.png',
    encoding: '7bit',
    mimetype: 'image/png',
    buffer: buf,
    size: buf.length,
    ...overrides,
  };
}

describe('FileUploadValidator security tests', () => {
  const validator = new FileUploadValidator({
    maxSize: 5 * 1024 * 1024,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'application/pdf'],
    allowedExtensions: ['jpg', 'jpeg', 'png', 'pdf'],
  });

  it('accepts a valid PNG with matching magic bytes', async () => {
    const err = await validator.validate(makeFile({}));
    expect(err).toBeNull();
  });

  it('accepts a valid PDF with %PDF magic bytes', async () => {
    const pdfBuf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
    const err = await validator.validate(
      makeFile({
        originalname: 'invoice.pdf',
        mimetype: 'application/pdf',
        buffer: pdfBuf,
        size: pdfBuf.length,
      }),
    );
    expect(err).toBeNull();
  });

  it('rejects dangerous executable/script extensions even if MIME type is spoofed', async () => {
    const err = await validator.validate(
      makeFile({
        originalname: 'shell.php',
        mimetype: 'image/jpeg',
        buffer: Buffer.from('<?php system($_GET["c"]); ?>'),
        size: 28,
      }),
    );
    expect(err).toContain('not allowed for security reasons');
  });

  it('rejects MIME-to-extension spoofing (.png claiming application/pdf)', async () => {
    const err = await validator.validate(
      makeFile({
        originalname: 'fake.png',
        mimetype: 'application/pdf',
      }),
    );
    expect(err).toContain("doesn't match extension");
  });

  it('rejects JPEG extension with PHP/executable magic bytes', async () => {
    const phpBuf = Buffer.from('<?php echo "pwn"; ?>');
    const err = await validator.validate(
      makeFile({
        originalname: 'avatar.jpg',
        mimetype: 'image/jpeg',
        buffer: phpBuf,
        size: phpBuf.length,
      }),
    );
    expect(err).toBeTruthy();
  });

  it('rejects empty (0-byte) and oversized files', async () => {
    const emptyErr = await validator.validate(
      makeFile({ buffer: Buffer.alloc(0), size: 0 }),
    );
    expect(emptyErr).toContain('Empty files are not allowed');

    const bigErr = await validator.validate(
      makeFile({ size: 6 * 1024 * 1024 }),
    );
    expect(bigErr).toContain('exceeds maximum size');
  });
});
