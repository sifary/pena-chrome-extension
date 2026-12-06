/**
 * Zero-CDN lightweight tailwind-merge implementation
 */
export function twMerge(...inputs) {
  const tokens = inputs
    .filter(Boolean)
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const seen = new Map();
  for (const token of tokens) {
    // Deduplicate exact tokens and common single-value utility prefixes
    const prefixMatch = token.match(/^([a-z-]+)-/);
    const key = prefixMatch && ['bg', 'text', 'p', 'px', 'py', 'm', 'mx', 'my', 'w', 'h', 'rounded', 'border'].includes(prefixMatch[1])
      ? `${prefixMatch[1]}:${token.startsWith('text-') && /^text-(xs|sm|base|lg|xl|\d)/.test(token) ? 'size' : prefixMatch[1]}`
      : token;
    if (seen.has(key)) seen.delete(key);
    seen.set(key, token);
  }
  return Array.from(seen.values()).join(' ');
}

export default twMerge;
