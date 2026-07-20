import { describe, it, expect } from 'vitest';
import { sanitizeFilename, isValidFilename } from './filename.utils';

describe('sanitizeFilename', () => {
  it('should return the filename unchanged when it is already safe', () => {
    expect(sanitizeFilename('document.pdf')).toBe('document.pdf');
    expect(sanitizeFilename('my-file_v2.txt')).toBe('my-file_v2.txt');
  });

  it('should remove forward slashes', () => {
    expect(sanitizeFilename('path/to/file.txt')).toBe('pathtofile.txt');
  });

  it('should remove backslashes', () => {
    expect(sanitizeFilename('path\\to\\file.txt')).toBe('pathtofile.txt');
  });

  it('should remove directory traversal sequences', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('etcpasswd');
    expect(sanitizeFilename('..file..name.txt')).toBe('filename.txt');
  });

  it('should remove non-printable characters', () => {
    expect(sanitizeFilename('file\x00name.txt')).toBe('filename.txt');
    expect(sanitizeFilename('file\x1fname.txt')).toBe('filename.txt');
    expect(sanitizeFilename('file\x7fname.txt')).toBe('filename.txt');
  });

  it('should trim whitespace from both ends', () => {
    expect(sanitizeFilename('  file.txt  ')).toBe('file.txt');
  });

  it('should truncate filenames longer than 255 characters preserving extension', () => {
    const longName = 'a'.repeat(300) + '.pdf';
    const result = sanitizeFilename(longName);
    expect(result.length).toBe(255);
    expect(result.endsWith('.pdf')).toBe(true);
  });

  it('should truncate filenames without extension to 255 characters', () => {
    const longName = 'a'.repeat(300);
    const result = sanitizeFilename(longName);
    expect(result.length).toBe(255);
  });

  it('should return unnamed_file when result is empty after sanitization', () => {
    expect(sanitizeFilename('')).toBe('unnamed_file');
    expect(sanitizeFilename('/')).toBe('unnamed_file');
    expect(sanitizeFilename('\\\\')).toBe('unnamed_file');
    expect(sanitizeFilename('..')).toBe('unnamed_file');
    expect(sanitizeFilename('   ')).toBe('unnamed_file');
  });

  it('should handle combined dangerous content', () => {
    expect(sanitizeFilename('../../../\x00file\x1f.txt')).toBe('file.txt');
  });
});

describe('isValidFilename', () => {
  it('should return true for valid filenames', () => {
    expect(isValidFilename('document.pdf')).toBe(true);
    expect(isValidFilename('my-file_v2.txt')).toBe(true);
    expect(isValidFilename('file name with spaces.doc')).toBe(true);
    expect(isValidFilename('a')).toBe(true);
    expect(isValidFilename('123')).toBe(true);
  });

  it('should return false for empty string', () => {
    expect(isValidFilename('')).toBe(false);
  });

  it('should return false for filenames exceeding 255 characters', () => {
    expect(isValidFilename('a'.repeat(256))).toBe(false);
  });

  it('should return true for filenames of exactly 255 characters', () => {
    expect(isValidFilename('a'.repeat(255))).toBe(true);
  });

  it('should return false for filenames with path separators', () => {
    expect(isValidFilename('path/file.txt')).toBe(false);
    expect(isValidFilename('path\\file.txt')).toBe(false);
  });

  it('should return false for filenames with special characters', () => {
    expect(isValidFilename('file<name>.txt')).toBe(false);
    expect(isValidFilename('file:name.txt')).toBe(false);
    expect(isValidFilename('file|name.txt')).toBe(false);
    expect(isValidFilename('file?name.txt')).toBe(false);
    expect(isValidFilename('file*name.txt')).toBe(false);
  });

  it('should return false for filenames with non-printable characters', () => {
    expect(isValidFilename('file\x00name')).toBe(false);
    expect(isValidFilename('file\x1fname')).toBe(false);
  });

  it('should allow hyphens, underscores, dots, and spaces', () => {
    expect(isValidFilename('my-file_name.v2 final')).toBe(true);
  });
});
