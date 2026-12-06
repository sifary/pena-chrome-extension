/**
 * Zero-CDN local clsx implementation
 */
export function clsx(...inputs) {
  const classes = [];
  for (const input of inputs) {
    if (!input) continue;
    const t = typeof input;
    if (t === 'string' || t === 'number') {
      classes.push(String(input));
    } else if (Array.isArray(input)) {
      const inner = clsx(...input);
      if (inner) classes.push(inner);
    } else if (t === 'object') {
      for (const [key, val] of Object.entries(input)) {
        if (val) classes.push(key);
      }
    }
  }
  return classes.join(' ');
}

export default clsx;
