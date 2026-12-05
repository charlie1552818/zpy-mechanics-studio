import { SITE_CONFIG } from '../data/siteConfig';

const STORAGE_KEY = `${SITE_CONFIG.appId}-read-refs-v1`;
const EVENT_NAME = 'study-ref-read-change';

export function makeRefReadKey(pdfUrl: string, startPage: number, endPage?: number): string {
  const end = endPage && endPage >= startPage ? endPage : startPage;
  return `${pdfUrl}#${startPage}-${end}`;
}

export function loadReadRefKeys(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function markRefSectionRead(pdfUrl: string, startPage: number, endPage?: number): void {
  try {
    const key = makeRefReadKey(pdfUrl, startPage, endPage);
    const cur = loadReadRefKeys();
    if (!cur[key]) {
      cur[key] = Date.now();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cur));
      window.dispatchEvent(new CustomEvent(EVENT_NAME));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function subscribeReadRefChanges(cb: () => void): () => void {
  window.addEventListener(EVENT_NAME, cb);
  return () => window.removeEventListener(EVENT_NAME, cb);
}

export function formatPageRange(startPage: number, endPage?: number): string {
  if (endPage && endPage > startPage) {
    return `P.${startPage}–${endPage}`;
  }
  return `P.${startPage}`;
}
