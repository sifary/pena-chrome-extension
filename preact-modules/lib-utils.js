import { clsx } from './lib/clsx.js';
import { twMerge } from './lib/tailwind-merge.js';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
