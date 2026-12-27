import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merge Tailwind classes with clsx; use for conditional/merged classNames.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Split an array into chunks of at most `size` elements (keeps list DOM nodes below Lighthouse's 60-child threshold).
 */
export function chunkArray<T>(items: readonly T[], size = 40): T[][] {
  if (size <= 0 || items.length === 0) return items.length ? [[...items]] : [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}
