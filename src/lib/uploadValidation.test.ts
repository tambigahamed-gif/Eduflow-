import { describe, expect, it } from 'vitest';
import { acceptedFileTypes, getUploadMime, validateUploadFile } from './uploadValidation';

function file(name: string, type: string, size: number) {
  return { name, type, size } as File;
}

describe('upload file profiles', () => {
  it('accepts supported resource types and returns a MIME inferred from extension when absent', () => {
    expect(validateUploadFile(file('cours.pdf', 'application/pdf', 1024), 'resource')).toBeNull();
    expect(getUploadMime(file('fiche.docx', '', 2048), 'resource')).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  });

  it('rejects mismatched MIME and extension pairs', () => {
    expect(validateUploadFile(file('image.pdf', 'image/png', 1024), 'resource')).toContain('Format refusé');
    expect(validateUploadFile(file('clip.webm', 'video/mp4', 1024), 'legacyContribution')).toContain('Format refusé');
  });

  it('rejects empty files and enforces the configured size ceilings', () => {
    expect(validateUploadFile(file('vide.pdf', 'application/pdf', 0), 'resource')).toBe('Le fichier est vide.');
    expect(validateUploadFile(file('grand.pdf', 'application/pdf', 50 * 1024 * 1024 + 1), 'resource')).toContain('dépasse la limite');
    expect(validateUploadFile(file('grand.mp4', 'video/mp4', 2 * 1024 * 1024 * 1024 + 1), 'video')).toContain('dépasse la limite');
  });

  it('exposes browser accept filters from the same profile definitions', () => {
    expect(acceptedFileTypes('resource')).toContain('.pdf');
    expect(acceptedFileTypes('video')).toContain('video/mp4');
  });
});
