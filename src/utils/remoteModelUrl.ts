export type ModelUrlValidationResult =
  | { ok: true; url: string; fileName: string; normalizedFromGitHubBlob: boolean }
  | { ok: false; error: string };

export type RemoteModelResponseValidation =
  | { ok: true }
  | { ok: false; error: string };

const GITHUB_BLOB_PATH_RE = /^\/([^/]+)\/([^/]+)\/blob\/(.+)$/;
const HTML_BODY_START_RE = /^(?:<!doctype\s+html\b|<html\b)/i;

/**
 * Validates a user-entered remote BNGL URL and normalizes standard GitHub
 * blob links to their raw.githubusercontent.com equivalents so beginners who
 * paste a GitHub file page URL still get raw BNGL instead of HTML.
 */
export function validateAndNormalizeModelUrl(rawUrl: string): ModelUrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter an http:// or https:// URL to a .bngl file.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: 'Enter a valid URL starting with https:// or http:// (e.g. https://raw.githubusercontent.com/.../model.bngl).',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Only http:// and https:// URLs are supported.' };
  }

  let fetchUrl = parsed.toString();
  let normalizedFromGitHubBlob = false;
  if (parsed.hostname === 'github.com' || parsed.hostname === 'www.github.com') {
    const blobMatch = parsed.pathname.match(GITHUB_BLOB_PATH_RE);
    if (blobMatch) {
      const [, owner, repo, rest] = blobMatch;
      fetchUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${rest}`;
      normalizedFromGitHubBlob = true;
    }
  }

  const normalizedUrl = new URL(fetchUrl);
  const rawSegment = normalizedUrl.pathname.split('/').filter(Boolean).pop() ?? '';
  let fileName = 'remote_model.bngl';
  if (rawSegment) {
    try {
      fileName = decodeURIComponent(rawSegment) || 'remote_model.bngl';
    } catch {
      fileName = rawSegment;
    }
  }

  return { ok: true, url: fetchUrl, fileName, normalizedFromGitHubBlob };
}

/**
 * Guards against loading empty files or HTML error/SPA pages into the BNGL editor.
 */
export function validateRemoteModelResponse(
  contentType: string | null,
  body: string,
): RemoteModelResponseValidation {
  const trimmed = body.trim();
  if (!trimmed) {
    return { ok: false, error: 'The fetched file is empty.' };
  }
  const normalizedType = (contentType ?? '').toLowerCase();
  if (normalizedType.includes('text/html') || HTML_BODY_START_RE.test(trimmed)) {
    return {
      ok: false,
      error: 'The URL returned an HTML web page instead of a raw BNGL file. Use a direct or raw file link.',
    };
  }
  return { ok: true };
}

export function formatRemoteFetchError(err: unknown): string {
  if (err instanceof TypeError && /fetch|network/i.test(err.message)) {
    return 'Network error or CORS restriction blocked fetching this URL. Download the .bngl file and open it locally instead.';
  }
  const message = err instanceof Error ? err.message.trim() : String(err ?? '').trim();
  return message || 'Failed to fetch URL.';
}
