import { SITE_CONFIG } from '../data/siteConfig';

export interface ParsedPptChip {
  docFile: string;
  slideNum: number;
  label: string;
}

export function parsePptRefChips(refText: string, chapterId: string): ParsedPptChip[] {
  const chips: ParsedPptChip[] = [];
  const seen = new Set<string>();
  const deckKeys = Object.keys(SITE_CONFIG.pptPdfMap);

  for (const docFile of deckKeys) {
    const escaped = docFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`${escaped}(?:\\s*[SpP](\\d+)(?:[–-](?:[SpP])?(\\d+))?)?`, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(refText)) !== null) {
      const slideNum = m[1] ? parseInt(m[1], 10) : 1;
      const rangeEnd = m[2] ? `~${parseInt(m[2], 10)}` : '';
      const key = `${docFile}:${slideNum}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const shortName = SITE_CONFIG.pptPdfMap[docFile]?.displayName ?? docFile;
      chips.push({
        docFile,
        slideNum,
        label: m[1] ? `${shortName} 第${slideNum}${rangeEnd}页` : `${shortName} 第1页`,
      });
    }
  }

  if (chips.length === 0) {
    const fallbackDeck = SITE_CONFIG.chapterToDeck[chapterId] ?? deckKeys[0];
    if (fallbackDeck) {
      const shortName = SITE_CONFIG.pptPdfMap[fallbackDeck]?.displayName ?? fallbackDeck;
      chips.push({
        docFile: fallbackDeck,
        slideNum: 1,
        label: `${shortName} 第1页`,
      });
    }
  }

  return chips.slice(0, 3);
}
