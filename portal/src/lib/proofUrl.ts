export const getReachableProofUrl = (value?: string) => {
  if (!value) return '';

  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;

  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed?.uri === 'string' && /^https?:\/\//i.test(parsed.uri)) {
      return parsed.uri;
    }
  } catch {
    return '';
  }

  return '';
};

/**
 * Stored proof URLs embed the API host from upload time (e.g. localhost),
 * which is unreachable from other devices/networks. The API always serves
 * its own uploads, so rewrite /uploads/ links to the currently configured
 * API host. Pass-through for anything else.
 */
export const resolveProofUrl = (value?: string) => {
  const url = getReachableProofUrl(value);
  if (!url) return '';
  try {
    const parsed = new URL(url);
    const uploadPath = parsed.pathname.replace(/^\/api(?=\/uploads\/)/, '');
    if (!uploadPath.startsWith('/uploads/')) return url;
    const base = new URL(import.meta.env.VITE_API_URL || 'http://localhost:3000', window.location.origin);
    base.pathname = base.pathname.replace(/\/$/, '') + uploadPath;
    base.search = parsed.search;
    return base.toString();
  } catch {
    return url;
  }
};

export const isPdfProofUrl = (url: string) => /\.pdf(?:[?#].*)?$/i.test(url);

export const isImageProofUrl = (url: string) => /\.(png|jpe?g|gif|webp|bmp|heic|heif)(?:[?#].*)?$/i.test(url);
