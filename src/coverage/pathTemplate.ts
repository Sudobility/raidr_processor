/**
 * Collapses concrete URL paths into endpoint templates so that
 * `/users/42` and `/users/43` count as one endpoint.
 */
const NUMERIC_RE = /^\d+$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HASH_RE = /^[0-9a-f]{16,}$/i;
const OPAQUE_RE = /^[A-Za-z0-9_-]{24,}$/;

function templateSegment(segment: string): string {
  if (segment === '') return segment;
  if (NUMERIC_RE.test(segment)) return '{id}';
  if (UUID_RE.test(segment)) return '{uuid}';
  if (HASH_RE.test(segment)) return '{hash}';
  if (OPAQUE_RE.test(segment)) return '{token}';
  return segment;
}

/**
 * Replaces variable-looking path segments with placeholders, checked in this
 * order: all digits → `{id}`, UUID → `{uuid}`, 16+ hex chars → `{hash}`, 24+
 * URL-safe chars → `{token}`. Placeholder names are not unique, so
 * `/a/1/b/2` becomes `/a/{id}/b/{id}`.
 */
export function toPathTemplate(pathname: string): string {
  return pathname.split('/').map(templateSegment).join('/');
}

/** A numbered API version as a bare path segment: `/3/…`, `/1.1/…`, `/2024/…`. */
const VERSION_SEGMENT_RE = /^\d+(?:\.\d+)*$/;

/**
 * Specialize a template against the concrete paths that produced it: undo the
 * one case where {@link toPathTemplate} over-generalizes. It rewrites every
 * all-digit segment to `{id}`, which is right for a resource id (`/users/42`)
 * but wrong for a numbered API *version* — resy's `/3/venuesearch/search`
 * becomes `/{id}/venuesearch/search`, forcing callers to guess the `3`.
 *
 * Only the leading path segment is reconsidered, and only when it is a bare
 * numeric version that every observed path agreed on: that is the version
 * pattern (`/3/…`, `/1.1/…`) and nothing else. A deeper numeric placeholder is
 * a resource id and stays a parameter even if the crawl happened to see one
 * value (`/users/42` seen once must not freeze into `/users/42`); a leading
 * segment that varied across samples stays a parameter too. `pathnames` are the
 * concrete `url.pathname`s of the endpoint's samples. The endpoint key is
 * deliberately NOT re-derived from the result, so grouping and coverage keep
 * the fully-templatized key.
 */
export function specializeTemplate(
  template: string,
  pathnames: string[]
): string {
  const tSegs = template.split('/');
  // Index 1 is the first segment after the leading slash (index 0 is empty).
  const seg = tSegs[1];
  if (!seg || !(seg.startsWith('{') && seg.endsWith('}'))) return template;
  const rows = pathnames
    .map(p => p.split('/'))
    .filter(r => r.length === tSegs.length);
  if (rows.length === 0) return template;
  const values = new Set(rows.map(r => r[1]));
  if (values.size !== 1) return template;
  const only = [...values][0] ?? '';
  if (!VERSION_SEGMENT_RE.test(only)) return template;
  tSegs[1] = only;
  return tSegs.join('/');
}

/**
 * Canonical endpoint identity, `"<METHOD> <template>"`, e.g. `GET /users/{id}`.
 * The query string and origin are dropped. This key joins the API model, the
 * route model, replay recordings and coverage, so changing its format changes
 * all of them.
 */
export function endpointKey(method: string, url: string): string {
  try {
    return `${method} ${toPathTemplate(new URL(url).pathname)}`;
  } catch {
    return `${method} ${url}`;
  }
}
