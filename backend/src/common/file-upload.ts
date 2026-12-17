import crypto from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';

export interface UploadedFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export interface FileUploadOptions {
  /** Maximum file size in bytes (default: 10MB) */
  maxSize?: number;
  /** Allowed MIME types (default: images, PDFs, common docs) */
  allowedMimeTypes?: string[];
  /** Allowed file extensions (default: common safe extensions) */
  allowedExtensions?: string[];
  /** Custom validation function */
  validate?: (file: UploadedFile) => Promise<string | null>;
}

/** Default allowed MIME types for uploads */
export const DEFAULT_ALLOWED_MIME_TYPES = [
  // Images
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  // Documents
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
  // Archives (optional, restrict in production)
  'application/zip',
  'application/x-rar-compressed',
] as const;

/** Default allowed file extensions */
export const DEFAULT_ALLOWED_EXTENSIONS = [
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'svg',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'txt', 'csv',
  'zip', 'rar',
] as const;

/** Dangerous extensions that should never be allowed */
export const DANGEROUS_EXTENSIONS = [
  'exe', 'bat', 'cmd', 'com', 'scr', 'pif', 'vbs', 'js', 'jar',
  'php', 'asp', 'aspx', 'jsp', 'py', 'rb', 'pl', 'sh', 'ps1',
  'msi', 'dll', 'sys', 'drv', 'ocx', 'cpl', 'gadget',
] as const satisfies readonly string[];

@Injectable()
export class FileUploadValidator {
  private readonly maxSize: number;
  private readonly allowedMimeTypes: Set<string>;
  private readonly allowedExtensions: Set<string>;
  private readonly customValidator?: (file: UploadedFile) => Promise<string | null>;

  constructor(options: FileUploadOptions = {}) {
    this.maxSize = options.maxSize ?? 10 * 1024 * 1024; // 10MB
    this.allowedMimeTypes = new Set(options.allowedMimeTypes ?? DEFAULT_ALLOWED_MIME_TYPES);
    this.allowedExtensions = new Set(options.allowedExtensions ?? DEFAULT_ALLOWED_EXTENSIONS);
    this.customValidator = options.validate;
  }

  /**
   * Validates a single uploaded file
   * Returns error message if invalid, null if valid
   */
  async validate(file: UploadedFile): Promise<string | null> {
    // 1. Check file size
    if (file.size > this.maxSize) {
      return `File "${file.originalname}" exceeds maximum size of ${this.formatBytes(this.maxSize)}`;
    }

    // 2. Check for empty file
    if (file.size === 0) {
      return 'Empty files are not allowed';
    }

    // 3. Validate MIME type
    if (!this.allowedMimeTypes.has(file.mimetype)) {
      return `File type "${file.mimetype}" is not allowed`;
    }

    // 4. Validate extension
    const ext = this.getExtension(file.originalname).toLowerCase();
    type DangerousExt = typeof DANGEROUS_EXTENSIONS[number];
    if (DANGEROUS_EXTENSIONS.includes(ext as DangerousExt)) {
      return `File extension ".${ext}" is not allowed for security reasons`;
    }
    if (!this.allowedExtensions.has(ext)) {
      return `File extension ".${ext}" is not allowed`;
    }

    // 5. Validate MIME type matches extension (basic spoofing check)
    if (!this.mimeMatchesExtension(file.mimetype, ext)) {
      return `File type mismatch: "${file.mimetype}" doesn't match extension ".${ext}"`;
    }

    // 6. Custom validation
    if (this.customValidator) {
      const customError = await this.customValidator(file);
      if (customError) return customError;
    }

    // 7. Basic content validation (magic bytes)
    const magicError = await this.validateMagicBytes(file);
    if (magicError) return magicError;

    return null;
  }

  /**
   * Validates multiple files
   */
  async validateAll(files: UploadedFile[]): Promise<{ valid: UploadedFile[]; errors: string[] }> {
    const valid: UploadedFile[] = [];
    const errors: string[] = [];

    for (const file of files) {
      const error = await this.validate(file);
      if (error) {
        errors.push(error);
      } else {
        valid.push(file);
      }
    }

    return { valid, errors };
  }

  /**
   * Generates a secure filename preserving original extension
   */
  generateSecureFilename(originalName: string): string {
    const ext = this.getExtension(originalName).toLowerCase();
    const randomPart = crypto.randomBytes(16).toString('hex');
    const timestamp = Date.now();
    return `${timestamp}-${randomPart}.${ext}`;
  }

  /**
   * Sanitizes original filename for safe storage/display
   */
  sanitizeFilename(filename: string): string {
    return filename
      .replace(/[^a-zA-Z0-9._-]/g, '_') // Replace special chars
      .replace(/\.+/g, '.') // Collapse multiple dots
      .replace(/^_+|_+$/g, '') // Trim underscores
      .slice(0, 255); // Limit length
  }

  private getExtension(filename: string): string {
    const parts = filename.split('.');
    return parts.length > 1 ? parts.pop()! : '';
  }

  private formatBytes(bytes: number): string {
    if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)}GB`;
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
    if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)}KB`;
    return `${bytes}B`;
  }

  private mimeMatchesExtension(mime: string, ext: string): boolean {
    const mimeToExt: Record<string, string[]> = {
      'image/jpeg': ['jpg', 'jpeg'],
      'image/png': ['png'],
      'image/gif': ['gif'],
      'image/webp': ['webp'],
      'image/svg+xml': ['svg'],
      'application/pdf': ['pdf'],
      'application/msword': ['doc'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
      'application/vnd.ms-excel': ['xls'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['xlsx'],
      'text/plain': ['txt'],
      'text/csv': ['csv'],
      'application/zip': ['zip'],
      'application/x-rar-compressed': ['rar'],
    };

    const validExts = mimeToExt[mime];
    if (!validExts) return true; // Unknown MIME - allow if extension is allowed
    return validExts.includes(ext);
  }

  private async validateMagicBytes(file: UploadedFile): Promise<string | null> {
    const signature = file.buffer.slice(0, 16);
    const ext = this.getExtension(file.originalname).toLowerCase();

    // Known magic bytes
    const magicBytes: Record<string, number[][]> = {
      jpg: [[0xff, 0xd8, 0xff]],
      png: [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
      gif: [[0x47, 0x49, 0x46, 0x38, 0x37, 0x61], [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]],
      webp: [[0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]],
      pdf: [[0x25, 0x50, 0x44, 0x46]],
      zip: [[0x50, 0x4b, 0x03, 0x04], [0x50, 0x4b, 0x05, 0x06], [0x50, 0x4b, 0x07, 0x08]],
    };

    const expected = magicBytes[ext];
    if (!expected) return null; // No magic bytes defined for this extension

    for (const magic of expected) {
      if (magic.every((byte, i) => signature[i] === byte)) {
        return null; // Match found
      }
    }

    return `File content doesn't match .${ext} format`;
  }
}

/**
 * Creates a file upload validator with common presets
 */
export function createFileValidator(preset: 'image' | 'document' | 'strict' = 'document'): FileUploadValidator {
  switch (preset) {
    case 'image':
      return new FileUploadValidator({
        maxSize: 5 * 1024 * 1024, // 5MB
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
        allowedExtensions: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
      });
    case 'document':
      return new FileUploadValidator({
        maxSize: 10 * 1024 * 1024, // 10MB
        allowedMimeTypes: [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'text/plain',
          'image/jpeg',
          'image/png',
        ],
        allowedExtensions: ['pdf', 'doc', 'docx', 'txt', 'jpg', 'jpeg', 'png'],
      });
    case 'strict':
      return new FileUploadValidator({
        maxSize: 1 * 1024 * 1024, // 1MB
        allowedMimeTypes: ['application/pdf'],
        allowedExtensions: ['pdf'],
      });
    default:
      return new FileUploadValidator();
  }
}