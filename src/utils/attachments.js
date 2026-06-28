import * as FileSystem from 'expo-file-system/legacy';

const ATTACHMENT_CACHE_DIR = `${FileSystem.cacheDirectory}goldvault-attachment-cache/`;

export function isImageAttachment(attachment) {
  if (!attachment) return false;
  if (attachment.kind === 'photo') return true;
  if (attachment.mimeType?.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|heic|heif)$/i.test(attachment.name || attachment.uri || '');
}

export function sanitizeFileName(value, fallback = 'attachment') {
  return (value || fallback)
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getAttachmentExtension(attachment) {
  const fromName = (attachment?.name || '').match(/(\.[a-zA-Z0-9]+)$/)?.[1];
  if (fromName) return fromName;

  switch (attachment?.mimeType) {
    case 'application/pdf': return '.pdf';
    case 'image/png': return '.png';
    case 'image/webp': return '.webp';
    case 'image/heic': return '.heic';
    case 'image/heif': return '.heif';
    default:
      if (attachment?.mimeType?.includes('jpeg') || attachment?.mimeType?.includes('jpg')) return '.jpg';
      return '';
  }
}

export function getAttachmentMimeType(attachment) {
  if (attachment?.mimeType) return attachment.mimeType;
  const extension = getAttachmentExtension(attachment).toLowerCase();

  switch (extension) {
    case '.pdf': return 'application/pdf';
    case '.png': return 'image/png';
    case '.webp': return 'image/webp';
    case '.heic': return 'image/heic';
    case '.heif': return 'image/heif';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    default:
      return 'application/octet-stream';
  }
}

export async function ensureAttachmentCacheDirectoryAsync() {
  const info = await FileSystem.getInfoAsync(ATTACHMENT_CACHE_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(ATTACHMENT_CACHE_DIR, { intermediates: true });
  }
}

export async function createAttachmentFromAssetAsync(kind, asset, index = 0) {
  const fallbackName = kind === 'bill'
    ? `Bill ${Date.now() + index}`
    : `Jewellery Photo ${Date.now() + index}`;

  let base64 = null;
  if (asset?.uri) {
    try {
      base64 = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
    } catch (error) {
      console.warn('Could not read attachment as base64:', error);
    }
  }

  return {
    id: `${kind}-${Date.now()}-${index}-${Math.round(Math.random() * 100000)}`,
    kind,
    name: asset.fileName || asset.name || fallbackName,
    uri: asset.uri,
    mimeType: asset.mimeType || null,
    size: asset.fileSize || asset.size || null,
    base64,
  };
}

export function getAttachmentPreviewUri(attachment) {
  if (!attachment) return null;
  if (attachment.base64 && attachment.mimeType?.startsWith('image/')) {
    return `data:${attachment.mimeType};base64,${attachment.base64}`;
  }
  return attachment.uri || null;
}

export async function materializeAttachmentFileAsync(attachment) {
  if (!attachment) {
    throw new Error('Missing attachment');
  }

  if (attachment.uri) {
    try {
      const info = await FileSystem.getInfoAsync(attachment.uri);
      if (info.exists && !info.isDirectory) {
        return attachment.uri;
      }
    } catch (error) {
      console.warn('Attachment uri check failed:', error);
    }
  }

  if (!attachment.base64) {
    throw new Error('No file data available for this attachment');
  }

  await ensureAttachmentCacheDirectoryAsync();

  const extension = getAttachmentExtension(attachment);
  const safeName = sanitizeFileName(attachment.name, 'attachment');
  const fileName = safeName.endsWith(extension) ? safeName : `${safeName}${extension}`;
  const targetUri = `${ATTACHMENT_CACHE_DIR}${Date.now()}-${fileName}`;

  await FileSystem.writeAsStringAsync(targetUri, attachment.base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  return targetUri;
}
