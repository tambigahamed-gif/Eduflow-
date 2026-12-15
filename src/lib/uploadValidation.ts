export type UploadProfile = 'resource' | 'legacyContribution' | 'video';

type Format = { mime: string; extensions: readonly string[] };
type Profile = { label: string; maxBytes: number; formats: readonly Format[] };

const MIB = 1024 * 1024;
export const uploadProfiles: Record<UploadProfile, Profile> = {
  resource: {
    label: 'PDF, DOCX, image, audio ou texte',
    maxBytes: 50 * MIB,
    formats: [
      { mime: 'application/pdf', extensions: ['.pdf'] },
      { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', extensions: ['.docx'] },
      { mime: 'image/jpeg', extensions: ['.jpg', '.jpeg'] },
      { mime: 'image/png', extensions: ['.png'] },
      { mime: 'image/webp', extensions: ['.webp'] },
      { mime: 'audio/mpeg', extensions: ['.mp3'] },
      { mime: 'audio/mp4', extensions: ['.m4a', '.mp4'] },
      { mime: 'text/plain', extensions: ['.txt'] },
    ],
  },
  legacyContribution: {
    label: 'PDF, MP4 ou WebM',
    maxBytes: 50 * MIB,
    formats: [
      { mime: 'application/pdf', extensions: ['.pdf'] },
      { mime: 'video/mp4', extensions: ['.mp4'] },
      { mime: 'video/webm', extensions: ['.webm'] },
    ],
  },
  video: {
    label: 'vidéo MP4',
    maxBytes: 2 * 1024 * MIB,
    formats: [{ mime: 'video/mp4', extensions: ['.mp4'] }],
  },
};

export function acceptedFileTypes(profile: UploadProfile): string {
  const formats = uploadProfiles[profile].formats;
  return [...new Set(formats.flatMap((format) => [format.mime, ...format.extensions]))].join(',');
}

export function getUploadMime(file: Pick<File, 'name' | 'type'>, profile: UploadProfile): string | null {
  const name = file.name.toLocaleLowerCase();
  const format = uploadProfiles[profile].formats.find((candidate) => candidate.extensions.some((extension) => name.endsWith(extension)));
  if (!format || (file.type && file.type !== format.mime)) return null;
  return format.mime;
}

export function validateUploadFile(file: Pick<File, 'name' | 'type' | 'size'>, profile: UploadProfile): string | null {
  const rules = uploadProfiles[profile];
  if (file.size <= 0) return 'Le fichier est vide.';
  if (file.size > rules.maxBytes) return `Le fichier dépasse la limite de ${formatFileSize(rules.maxBytes)}.`;
  if (!getUploadMime(file, profile)) return `Format refusé. Formats acceptés : ${rules.label}.`;
  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < MIB) return `${Math.max(1, Math.round(bytes / 1024))} Kio`;
  if (bytes >= 1024 * MIB) return `${(bytes / (1024 * MIB)).toFixed(1)} Gio`;
  return `${(bytes / MIB).toFixed(1)} Mio`;
}
