import { SITE_CONFIG } from '../data/siteConfig';

const SYNONYM_MAP: Record<string, string[]> = SITE_CONFIG.synonymMap;
const SHORT_SHORTHAND_KEYS = new Set<string>(SITE_CONFIG.shortShorthandKeys ?? []);
const FALSE_COMPOUND_GUARD: Record<string, RegExp> = {};
const PINYIN_INITIALS: Record<string, string[]> = SITE_CONFIG.pinyinInitials;

const FUZZY_ASCII_TERMS: string[] = Array.from(
  new Set(
    [
      ...Object.keys(SYNONYM_MAP),
      ...Object.values(SYNONYM_MAP).flat(),
      ...SITE_CONFIG.hotKeywords,
    ]
      .map((s) => s.toLowerCase().trim())
      .filter((s) => /^[a-z]{4,}$/.test(s)),
  ),
);

function editDistanceAtMostOne(a: string, b: string): boolean {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (la > lb) i += 1;
      else if (lb > la) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  if (i < la || j < lb) edits += 1;
  return edits <= 1;
}

export interface ExpandedQuery {
  raw: string;
  terms: string[];
  expandedAliases: string[];
  isShortAlias: boolean;
  exactOnly: boolean;
  availableAliases: string[];
}

export function expandSearchQuery(
  rawQuery: string,
  options?: { exactOnly?: boolean },
): ExpandedQuery {
  const raw = rawQuery.trim().toLowerCase();
  const exactOnly = Boolean(options?.exactOnly);
  if (!raw) {
    return {
      raw: '',
      terms: [],
      expandedAliases: [],
      isShortAlias: false,
      exactOnly,
      availableAliases: [],
    };
  }

  const available = new Set<string>();
  const addAvailable = (val: string) => {
    const low = val.toLowerCase();
    if (low !== raw) available.add(val);
  };

  if (SYNONYM_MAP[raw]) SYNONYM_MAP[raw].forEach(addAvailable);
  if (PINYIN_INITIALS[raw]) PINYIN_INITIALS[raw].forEach(addAvailable);
  if (/^[a-z]{4,}$/.test(raw)) {
    for (const candidate of FUZZY_ASCII_TERMS) {
      if (candidate !== raw && editDistanceAtMostOne(raw, candidate)) {
        addAvailable(candidate);
        if (SYNONYM_MAP[candidate]) SYNONYM_MAP[candidate].forEach(addAvailable);
      }
    }
  }

  const availableAliases = Array.from(available);
  const isShortAlias = !exactOnly && SHORT_SHORTHAND_KEYS.has(raw) && availableAliases.length > 0;

  if (exactOnly) {
    return {
      raw,
      terms: [raw],
      expandedAliases: [],
      isShortAlias: false,
      exactOnly: true,
      availableAliases,
    };
  }

  const terms: string[] = [];
  if (isShortAlias) {
    availableAliases.forEach((a) => terms.push(a.toLowerCase()));
    terms.push(raw);
  } else {
    terms.push(raw);
    availableAliases.forEach((a) => terms.push(a.toLowerCase()));
  }

  return {
    raw,
    terms: Array.from(new Set(terms)),
    expandedAliases: availableAliases,
    isShortAlias,
    exactOnly: false,
    availableAliases,
  };
}

function matchesStandaloneShort(lowHaystack: string, shortTerm: string): boolean {
  if (!lowHaystack.includes(shortTerm)) return false;
  const guard = FALSE_COMPOUND_GUARD[shortTerm];
  if (!guard) return true;
  const cleaned = lowHaystack.replace(new RegExp(guard.source, 'g'), ' ');
  return cleaned.includes(shortTerm);
}

export function scoreSmartText(haystack: string, expanded: ExpandedQuery): number {
  if (expanded.terms.length === 0) return 3;
  const low = haystack.toLowerCase();

  if (expanded.exactOnly) {
    return low.includes(expanded.raw) ? 3 : 0;
  }

  if (expanded.isShortAlias) {
    const primary = expanded.expandedAliases[0]?.toLowerCase();
    if (primary && low.includes(primary)) return 3;
    for (let i = 1; i < expanded.expandedAliases.length; i += 1) {
      if (low.includes(expanded.expandedAliases[i].toLowerCase())) return 2;
    }
    if (matchesStandaloneShort(low, expanded.raw)) return 2;
    return 0;
  }

  if (expanded.raw && low.includes(expanded.raw)) return 3;
  for (const a of expanded.expandedAliases) {
    if (low.includes(a.toLowerCase())) return 1;
  }
  return 0;
}

export function matchesSmartText(haystack: string, expanded: ExpandedQuery): boolean {
  return scoreSmartText(haystack, expanded) > 0;
}

export function pickHighlightTerm(haystack: string, expanded: ExpandedQuery): string | undefined {
  if (expanded.terms.length === 0) return undefined;
  const low = haystack.toLowerCase();
  if (expanded.exactOnly) return low.includes(expanded.raw) ? expanded.raw : undefined;

  if (expanded.isShortAlias) {
    for (const a of expanded.expandedAliases) {
      const al = a.toLowerCase();
      if (low.includes(al)) return a;
    }
    if (matchesStandaloneShort(low, expanded.raw)) return expanded.raw;
    return undefined;
  }

  if (expanded.raw && low.includes(expanded.raw)) return expanded.raw;
  for (const a of expanded.expandedAliases) {
    if (low.includes(a.toLowerCase())) return a;
  }
  return undefined;
}
