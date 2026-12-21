const POSITIONAL_OPTION_RE =
  /以上|上述|其余|均正确|均不正确|都不正确|全对|全错|([A-D]\s*[、和与及或]\s*[A-D])|选项\s*[A-D]/;

const TRUE_FALSE_RE = /^(正确|错误|对|错|T|F|True|False)$/i;

import { SITE_CONFIG } from '../data/siteConfig';
const SESSION_SALT_KEY = `${SITE_CONFIG.appId}-shuffle-salt-v1`;

/** Per-session random salt so even Round 1 gets a fresh option order on each new study session */
export function getSessionShuffleSalt(): number {
  try {
    const existing = window.sessionStorage.getItem(SESSION_SALT_KEY);
    if (existing && /^\d+$/.test(existing)) return Number(existing);
    const fresh = Math.floor(Math.random() * 899999) + 100000;
    window.sessionStorage.setItem(SESSION_SALT_KEY, String(fresh));
    return fresh;
  } catch {
    return 135791;
  }
}

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ShuffledOptionEntry<T> {
  item: T;
  originalKey: string;
  displayKey: string;
}

export interface ShuffledOptionResult<T> {
  entries: ShuffledOptionEntry<T>[];
  isShuffled: boolean;
  origToDisplay: Record<string, string>;
  displayToOrig: Record<string, string>;
}

export function canShuffleOptionTexts(texts: string[], questionType?: string): boolean {
  if (texts.length < 2) return false;
  if (questionType === '判断题') return false;
  if (texts.length === 2 && texts.every((t) => TRUE_FALSE_RE.test(t.trim()))) return false;
  if (texts.some((t) => POSITIONAL_OPTION_RE.test(t))) return false;
  return true;
}

const DISPLAY_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export function buildShuffledOptions<T>(
  items: T[],
  getKey: (item: T) => string,
  getText: (item: T) => string,
  seedKey: string,
  roundNumber: number,
  retryNonce: number,
  sessionSalt: number,
  questionType?: string,
  shuffleEnabled = true,
): ShuffledOptionResult<T> {
  const texts = items.map(getText);
  const canShuffle = shuffleEnabled && canShuffleOptionTexts(texts, questionType);

  let ordered = [...items];
  let isShuffled = false;

  if (canShuffle) {
    const seed = hashSeed(`${seedKey}|r=${roundNumber}|n=${retryNonce}|s=${sessionSalt}`);
    const rng = mulberry32(seed);
    for (let i = ordered.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = ordered[i];
      ordered[i] = ordered[j];
      ordered[j] = tmp;
    }

    // Ensure shuffled order differs from original order (or previous retry) whenever possible
    const sameAsOriginal = ordered.every((it, idx) => getKey(it) === getKey(items[idx]));
    if (sameAsOriginal && ordered.length >= 2) {
      const shift = 1 + (seed % (ordered.length - 1));
      ordered = [...ordered.slice(shift), ...ordered.slice(0, shift)];
    }

    isShuffled = !ordered.every((it, idx) => getKey(it) === getKey(items[idx]));
  }

  const origToDisplay: Record<string, string> = {};
  const displayToOrig: Record<string, string> = {};
  const entries: ShuffledOptionEntry<T>[] = ordered.map((item, idx) => {
    const originalKey = getKey(item);
    const displayKey = DISPLAY_LETTERS[idx] ?? originalKey;
    origToDisplay[originalKey] = displayKey;
    displayToOrig[displayKey] = originalKey;
    return { item, originalKey, displayKey };
  });

  return { entries, isShuffled, origToDisplay, displayToOrig };
}
