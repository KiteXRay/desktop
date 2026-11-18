/**
 * Minimal allow-list HTML sanitizer for rendered Markdown (release notes).
 *
 * Release notes are fetched from the network and rendered into a webview that has
 * access to privileged Go bindings (launch executables, install updates, …), so any
 * script execution there would be equivalent to code execution on the host.
 * Everything not explicitly allowed is unwrapped to text or removed.
 */

const ALLOWED_TAGS = new Set([
  'P', 'BR', 'HR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'UL', 'OL', 'LI', 'STRONG', 'B', 'EM', 'I', 'DEL', 'S',
  'CODE', 'PRE', 'BLOCKQUOTE', 'A', 'SPAN',
  'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
]);

const DROP_WITH_CONTENT = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT', 'SVG', 'MATH', 'FORM']);

export function isSafeHttpUrl(href: string | null | undefined): href is string {
  if (!href) return false;
  try {
    const u = new URL(href, 'https://invalid.invalid');
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname !== 'invalid.invalid';
  } catch {
    return false;
  }
}

function clean(node: Node) {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === Node.COMMENT_NODE) {
      child.remove();
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;

    const el = child as Element;
    const tag = el.tagName.toUpperCase();

    if (DROP_WITH_CONTENT.has(tag)) {
      el.remove();
      continue;
    }

    clean(el);

    if (!ALLOWED_TAGS.has(tag)) {
      // Unwrap: keep (already-cleaned) children, drop the element itself
      el.replaceWith(...Array.from(el.childNodes));
      continue;
    }

    const href = tag === 'A' ? el.getAttribute('href') : null;
    const title = el.getAttribute('title');
    for (const attr of Array.from(el.attributes)) {
      el.removeAttribute(attr.name);
    }
    if (tag === 'A') {
      if (isSafeHttpUrl(href)) {
        el.setAttribute('href', href);
        el.setAttribute('rel', 'noopener noreferrer');
      }
      if (title) el.setAttribute('title', title);
    }
  }
}

export function sanitizeHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html');
  clean(doc.body);
  return doc.body.innerHTML;
}
