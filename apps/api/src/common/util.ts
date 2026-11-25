import { AssetKind } from '@prisma/client';

export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'item';
}

export function kindFromMime(mime: string, filename = ''): AssetKind {
  if (mime.startsWith('video/')) return AssetKind.VIDEO;
  if (mime.startsWith('image/')) return AssetKind.IMAGE;
  if (mime.startsWith('audio/')) return AssetKind.AUDIO;
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (['mov', 'mp4', 'mxf', 'avi', 'mkv', 'm4v', 'braw', 'r3d'].includes(ext)) return AssetKind.VIDEO;
  if (['jpg', 'jpeg', 'png', 'heic', 'webp', 'gif', 'tif', 'tiff', 'arw', 'cr3', 'nef', 'dng'].includes(ext)) return AssetKind.IMAGE;
  if (['wav', 'mp3', 'aac', 'm4a', 'flac'].includes(ext)) return AssetKind.AUDIO;
  if (
    mime.startsWith('text/') ||
    mime.includes('pdf') ||
    mime.includes('document') ||
    mime.includes('sheet') ||
    mime.includes('presentation') ||
    ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'ai', 'psd', 'prproj', 'aep', 'drp'].includes(ext)
  )
    return AssetKind.DOCUMENT;
  return AssetKind.OTHER;
}

/** Strip path separators & control chars from an uploaded filename. */
export function safeFileName(name: string): string {
  return name.replace(/[/\\?%*:|"<>\x00-\x1f]/g, '_').slice(0, 180) || 'file';
}
