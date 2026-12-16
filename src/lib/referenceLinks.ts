import type { ReferenceLink } from '@/types/domain';

const YOUTUBE_HOST_RE = /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)$/i;

/** Classifies a URL as either a YouTube video or a blog/article reference. */
export function detectReferenceKind(url: string): 'youtube' | 'article' {
  try {
    const parsed = new URL(url);
    if (YOUTUBE_HOST_RE.test(parsed.hostname)) {
      return 'youtube';
    }
  } catch {
    // Fallback below
  }
  return 'article';
}

/** Validates and normalizes an external http/https reference URL, or returns null if invalid. */
export function normalizeReferenceUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const withScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname.includes('.')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/** Builds a clean ReferenceLink entry or returns null if the URL is invalid. */
export function buildReferenceLink(
  rawUrl: string,
  rawLabel?: string,
): ReferenceLink | null {
  const url = normalizeReferenceUrl(rawUrl);
  if (!url) return null;
  const label = rawLabel?.trim() || undefined;
  return {
    url,
    ...(label ? { label } : {}),
    kind: detectReferenceKind(url),
  };
}

/** Returns a concise human-friendly label for a saved ReferenceLink. */
export function formatReferenceLabel(link: ReferenceLink): string {
  if (link.label?.trim()) return link.label.trim();
  const kind = link.kind ?? detectReferenceKind(link.url);
  if (kind === 'youtube') return 'YouTube Video';
  try {
    const host = new URL(link.url).hostname.replace(/^www\./i, '');
    return host;
  } catch {
    return link.url;
  }
}
