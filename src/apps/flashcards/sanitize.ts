/**
 * Make LeetCode's statement HTML safe to render: an allowlist of formatting tags, no scripts, styles,
 * event handlers or non-https links. Runs in an inert DOMParser document, so nothing executes while
 * cleaning.
 */
const KEEP = new Set([
  'p', 'div', 'span', 'pre', 'code', 'strong', 'b', 'em', 'i', 'u', 's', 'sup', 'sub', 'small', 'br', 'hr',
  'ul', 'ol', 'li', 'blockquote', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'a', 'h3', 'h4', 'h5',
]);
/** Removed with everything inside them. */
const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta', 'svg', 'math', 'form', 'input', 'button', 'textarea', 'select', 'template', 'noscript', 'video', 'audio']);

const https = (url: string | null) => {
  try {
    return url !== null && new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
};

function clean(node: Element) {
  for (const child of Array.from(node.children)) {
    const tag = child.tagName.toLowerCase();
    if (DROP.has(tag)) {
      child.remove();
      continue;
    }
    clean(child);
    if (!KEEP.has(tag)) {
      child.replaceWith(...Array.from(child.childNodes));
      continue;
    }
    const src = child.getAttribute('src');
    const href = child.getAttribute('href');
    const alt = child.getAttribute('alt');
    for (const a of Array.from(child.attributes)) child.removeAttribute(a.name);
    if (tag === 'img') {
      if (!https(src)) {
        child.remove();
        continue;
      }
      child.setAttribute('src', src!);
      child.setAttribute('alt', alt ?? '');
      child.setAttribute('loading', 'lazy');
      child.setAttribute('referrerpolicy', 'no-referrer');
    }
    if (tag === 'a' && https(href)) {
      child.setAttribute('href', href!);
      child.setAttribute('target', '_blank');
      child.setAttribute('rel', 'noopener noreferrer');
    }
  }
}

export function sanitize(html: string): string {
  const doc = new DOMParser().parseFromString(`<!doctype html><body>${html}</body>`, 'text/html');
  clean(doc.body);
  return doc.body.innerHTML;
}
