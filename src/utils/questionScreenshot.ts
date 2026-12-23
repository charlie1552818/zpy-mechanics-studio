import katex from 'katex';

export interface ScreenshotMetaBadge {
  text: string;
  tone?: 'ink' | 'accent' | 'success' | 'warning' | 'default';
}

export interface FallbackOptionItem {
  label: string;
  text: string;
  isPicked: boolean;
}

export interface QuestionScreenshotPayload {
  /** Source DOM node holding the question stem (may include KaTeX, SVG, images, PDF canvases, crossref excerpts) */
  stemSourceEl: HTMLElement | null;
  /** Optional separate DOM node holding the MCQ option list */
  optionsSourceEl?: HTMLElement | null;
  /** Optional errata callout DOM node */
  errataSourceEl?: HTMLElement | null;
  /** Optional title DOM node (preserves rendered KaTeX in titles) */
  titleSourceEl?: HTMLElement | null;
  /** Optional plain title text when no titleSourceEl is provided */
  titleText?: string;
  /** Clean metadata badges shown in the screenshot header (never includes standard answer keys) */
  metaBadges: ScreenshotMetaBadge[];
  /** Whether this question is an objective/option question */
  hasOptions?: boolean;
  /** Fallback option items when the UI does not currently mount the option list (e.g. guided/blind walkthrough) */
  fallbackOptions?: FallbackOptionItem[];
  /** Displayed option labels chosen by the user (e.g. ['B'] or ['A', 'C']) */
  selectedDisplayLabels?: string[];
  /** Full untruncated user draft text for subjective/proof/calculation questions */
  draftText?: string;
  /** Optional MathLive LaTeX formula entered by the user */
  symbolicLatex?: string;
  /** Optional self-rating label (e.g. '已掌握' / '有点模糊' / '不会') */
  selfRatingLabel?: string;
  /** Compact footer caption identifying the site and question source */
  footerCaption: string;
  /** Fallback PNG filename when the browser restricts clipboard image writes */
  fallbackFilename: string;
  /** When true (e.g. Shift+Click), downloads the generated PNG directly instead of writing to clipboard */
  forceDownload?: boolean;
}

export interface ScreenshotResult {
  ok: boolean;
  mode: 'clipboard' | 'download' | 'error';
  message: string;
}

const EXCLUDE_SELECTORS = [
  '[data-screenshot-exclude="true"]',
  '.katex-mathml',
  '.kbd-tip',
  '.option-lock-bar',
  '.high-conf-alert',
  '.option-card__status',
  '.role-card--answer',
  '.role-card--guide',
  '.textbook-ref-strip',
  '.source-chip-row',
  '.history-box',
  '.quiz-nav-footer',
  '.tb-ex-actions',
  '.tb-ex-nav-footer',
  '.tb-ex-card__tools',
  '.tb-ex-draft',
  '.tb-ex-symbolic',
  '.crossref-embed-box .btn-group',
  '.crossref-embed-box__head button',
  '.practice-draft-actions',
  '.lab-inline-toggle',
  '.lab-card',
  '.btn-group[data-screenshot-actions="true"]',
];

// Session-wide font asset cache so woff2 binaries are converted to data URLs at most once per tab
const fontUrlDataCache = new Map<string, Promise<string | null>>();

interface ParsedFontFaceEntry {
  family: string;
  weight: string;
  style: string;
  unicodeRange: string;
  preferredUrl: string;
  preferredFormat: string;
}

let parsedFontFacesCache: ParsedFontFaceEntry[] | null = null;

function normalizeFamilyName(raw: string): string {
  return raw.replace(/^['"]+|['"]+$/g, '').trim();
}

function pickSinglePreferredFontSrc(
  srcValue: string,
  baseUrl: string,
): { url: string; format: string } | null {
  const candidates: Array<{ url: string; format: string }> = [];
  const re = /url\((['"]?)([^'")]+)\1\)(?:\s*format\((['"]?)([^'")]+)\3\))?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(srcValue)) !== null) {
    const rawUrl = m[2].trim();
    if (!rawUrl) continue;
    const isData = rawUrl.startsWith('data:');
    let absUrl = rawUrl;
    if (!isData) {
      try {
        absUrl = new URL(rawUrl, baseUrl).href;
      } catch {
        continue;
      }
    }
    const fmt = (m[4] || '').toLowerCase();
    const ext = isData ? '' : absUrl.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
    const format =
      fmt ||
      (rawUrl.includes('woff2') || ext === 'woff2'
        ? 'woff2'
        : rawUrl.includes('woff') || ext === 'woff'
          ? 'woff'
          : ext === 'ttf'
            ? 'truetype'
            : '');
    candidates.push({ url: absUrl, format });
  }
  if (candidates.length === 0) return null;
  // Strictly prefer a single compact woff2; fall back to woff only when no woff2 exists; never download .ttf alongside woff2
  const woff2 = candidates.find((c) => c.format === 'woff2' || c.url.includes('.woff2'));
  if (woff2) return { url: woff2.url, format: 'woff2' };
  const woff = candidates.find((c) => c.format === 'woff' || c.url.includes('.woff'));
  if (woff) return { url: woff.url, format: 'woff' };
  return candidates[0];
}

function collectFontFaceEntries(): ParsedFontFaceEntry[] {
  if (parsedFontFacesCache) return parsedFontFacesCache;
  const entries: ParsedFontFaceEntry[] = [];
  const seen = new Set<string>();

  const walkRules = (rules: CSSRuleList, baseUrl: string) => {
    for (let i = 0; i < rules.length; i += 1) {
      const rule = rules[i];
      if (rule instanceof CSSFontFaceRule) {
        const famRaw = rule.style.getPropertyValue('font-family');
        const family = normalizeFamilyName(famRaw);
        // Skip the 98-slice display font ZCOOL KuaiLe (headings inside .qshot-stage use var(--font-sans))
        if (!family || family === 'ZCOOL KuaiLe') continue;
        const src = rule.style.getPropertyValue('src');
        if (!src || !src.includes('url(')) continue;
        const picked = pickSinglePreferredFontSrc(src, baseUrl);
        if (!picked) continue;
        const weight = rule.style.getPropertyValue('font-weight') || '400';
        const style = rule.style.getPropertyValue('font-style') || 'normal';
        const unicodeRange = rule.style.getPropertyValue('unicode-range') || '';
        const key = `${family}|${weight}|${style}|${picked.url}`;
        if (seen.has(key)) continue;
        seen.add(key);
        entries.push({
          family,
          weight,
          style,
          unicodeRange,
          preferredUrl: picked.url,
          preferredFormat: picked.format,
        });
      } else if ('cssRules' in rule && (rule as CSSGroupingRule).cssRules) {
        walkRules((rule as CSSGroupingRule).cssRules, baseUrl);
      }
    }
  };

  for (let i = 0; i < document.styleSheets.length; i += 1) {
    const sheet = document.styleSheets[i];
    try {
      if (!sheet.cssRules?.length) continue;
      walkRules(sheet.cssRules, sheet.href || document.baseURI);
    } catch {
      // Ignore cross-origin sheets if any exist
    }
  }

  parsedFontFacesCache = entries;
  return entries;
}

function fetchFontAsDataUrl(url: string): Promise<string | null> {
  if (url.startsWith('data:')) return Promise.resolve(url);
  const cached = fontUrlDataCache.get(url);
  if (cached) return cached;

  const promise = (async () => {
    try {
      const resp = await fetch(url, {
        mode: 'same-origin',
        credentials: 'same-origin',
        cache: 'force-cache',
      });
      if (!resp.ok) return null;
      const blob = await resp.blob();
      return await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  })();

  fontUrlDataCache.set(url, promise);
  return promise;
}

function collectUsedFontFamilies(stageEl: HTMLElement): Set<string> {
  const used = new Set<string>();
  const addFamiliesFromString = (ff: string) => {
    for (const part of ff.split(',')) {
      const clean = normalizeFamilyName(part);
      if (clean && clean !== 'ZCOOL KuaiLe') used.add(clean);
    }
  };

  // Sample root stage + key text/math nodes (fast, avoids walking thousands of identical spans)
  addFamiliesFromString(window.getComputedStyle(stageEl).fontFamily);
  const sampleNodes = stageEl.querySelectorAll(
    'p, h1, h2, h3, strong, em, code, pre, .badge, .option-card__bubble, .option-card__text, .qshot-draft-text, .verbatim-mark, .katex, .katex span',
  );
  const limit = Math.min(sampleNodes.length, 600);
  for (let i = 0; i < limit; i += 1) {
    addFamiliesFromString(window.getComputedStyle(sampleNodes[i]).fontFamily);
  }

  // Also include any KaTeX font faces already loaded by the browser when math is present
  if (stageEl.querySelector('.katex') && document.fonts) {
    document.fonts.forEach((ff) => {
      if (ff.status === 'loaded') {
        const fam = normalizeFamilyName(ff.family);
        if (fam.startsWith('KaTeX_')) used.add(fam);
      }
    });
    used.add('KaTeX_Main');
    used.add('KaTeX_Math');
    used.add('KaTeX_Size1');
    used.add('KaTeX_Size2');
    used.add('KaTeX_Size3');
    used.add('KaTeX_Size4');
  }

  return used;
}

async function buildFastEmbeddedFontCss(stageEl: HTMLElement): Promise<string> {
  const allEntries = collectFontFaceEntries();
  if (allEntries.length === 0) return '';
  const usedFamilies = collectUsedFontFamilies(stageEl);
  const needed = allEntries.filter((e) => usedFamilies.has(e.family));
  if (needed.length === 0) return '';

  const rules = await Promise.all(
    needed.map(async (entry) => {
      const dataUrl = await fetchFontAsDataUrl(entry.preferredUrl);
      if (!dataUrl) return '';
      const fmtPart = entry.preferredFormat ? ` format("${entry.preferredFormat}")` : '';
      const rangePart = entry.unicodeRange ? ` unicode-range: ${entry.unicodeRange};` : '';
      return `@font-face { font-family: "${entry.family}"; font-style: ${entry.style}; font-weight: ${entry.weight}; src: url("${dataUrl}")${fmtPart};${rangePart} }`;
    }),
  );

  return rules.filter(Boolean).join('\n');
}

interface CanvasSnapshot {
  dataUrl: string;
  cssWidth: number;
  cssHeight: number;
}

function snapshotCanvases(root: HTMLElement): Array<CanvasSnapshot | null> {
  const canvases = Array.from(root.querySelectorAll('canvas'));
  return canvases.map((c) => {
    try {
      if (c.width === 0 || c.height === 0) return null;
      const rect = c.getBoundingClientRect();
      return {
        dataUrl: c.toDataURL('image/png'),
        cssWidth: rect.width || c.width,
        cssHeight: rect.height || c.height,
      };
    } catch {
      return null;
    }
  });
}

function snapshotLoadedImages(root: HTMLElement): Array<string | null> {
  const imgs = Array.from(root.querySelectorAll('img'));
  return imgs.map((img) => {
    try {
      if (!img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) return null;
      if (img.src.startsWith('data:')) return img.src;
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0);
      return c.toDataURL('image/png');
    } catch {
      return null;
    }
  });
}

function cloneSubtreeForScreenshot(source: HTMLElement): HTMLElement {
  const canvasSnaps = snapshotCanvases(source);
  const imgSnaps = snapshotLoadedImages(source);
  const clone = source.cloneNode(true) as HTMLElement;

  // Inline already-decoded images synchronously so modern-screenshot makes 0 extra network requests
  const clonedImgs = Array.from(clone.querySelectorAll('img'));
  clonedImgs.forEach((clonedImg, idx) => {
    const dataUrl = imgSnaps[idx];
    if (dataUrl) {
      clonedImg.src = dataUrl;
      clonedImg.removeAttribute('srcset');
      clonedImg.loading = 'eager';
    }
  });

  // Replace cloned empty canvases with crisp PNG snapshots before filtering
  const clonedCanvases = Array.from(clone.querySelectorAll('canvas'));
  clonedCanvases.forEach((clonedCanvas, idx) => {
    const snap = canvasSnaps[idx];
    if (!snap) return;
    const img = document.createElement('img');
    img.src = snap.dataUrl;
    img.alt = clonedCanvas.getAttribute('aria-label') || '题目原图';
    img.className = 'qshot-canvas-img';
    if (snap.cssWidth > 0) {
      img.style.width = `${Math.round(snap.cssWidth)}px`;
    }
    img.style.maxWidth = '100%';
    img.style.height = 'auto';
    img.style.display = 'block';
    clonedCanvas.replaceWith(img);
  });

  // Remove interactive controls, answer spoilers, explanations, and hidden MathML
  for (const sel of EXCLUDE_SELECTORS) {
    clone.querySelectorAll(sel).forEach((el) => el.remove());
  }

  // Normalize interactive option cards: preserve ONLY the user's own selection, never leak standard answer key
  clone.querySelectorAll('.option-card').forEach((node) => {
    const el = node as HTMLElement;
    el.removeAttribute('disabled');
    el.classList.remove(
      'option-card--correct',
      'option-card--wrong',
      'option-card--locked',
      'option-card--selected',
    );
    if (el.getAttribute('data-user-picked') === '1') {
      el.classList.add('option-card--selected', 'qshot-option--picked');
      const tag = document.createElement('span');
      tag.className = 'qshot-picked-tag';
      tag.textContent = '我的作答';
      el.appendChild(tag);
    }
  });

  // Normalize browse option pills when capturing from browse cards
  clone.querySelectorAll('.browse-opt-pill').forEach((node) => {
    const el = node as HTMLElement;
    if (el.getAttribute('data-user-picked') === '1') {
      el.classList.add('qshot-browse-opt--picked');
      const tag = document.createElement('span');
      tag.className = 'qshot-picked-tag qshot-picked-tag--sm';
      tag.textContent = '我的作答';
      el.appendChild(tag);
    }
  });

  // Ensure display formulas do not render scrollbars inside the static screenshot
  clone.querySelectorAll('.katex-display').forEach((node) => {
    const el = node as HTMLElement;
    el.style.overflowX = 'visible';
    el.style.overflowY = 'visible';
  });

  return clone;
}

function renderInlineMathToFragment(raw: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  const re = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    if (m.index > last) {
      frag.appendChild(document.createTextNode(raw.slice(last, m.index)));
    }
    const token = m[0];
    const isDisplay = token.startsWith('$$');
    const expr = isDisplay ? token.slice(2, -2).trim() : token.slice(1, -1).trim();
    const span = document.createElement('span');
    try {
      span.innerHTML = katex.renderToString(expr, {
        displayMode: isDisplay,
        throwOnError: false,
        output: 'html',
      });
    } catch {
      span.textContent = token;
    }
    frag.appendChild(span);
    last = m.index + token.length;
  }
  if (last < raw.length) {
    frag.appendChild(document.createTextNode(raw.slice(last)));
  }
  return frag;
}

function buildFallbackOptionsNode(items: FallbackOptionItem[]): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'option-list qshot-options';
  for (const item of items) {
    const card = document.createElement('div');
    card.className = item.isPicked
      ? 'option-card option-card--selected qshot-option--picked'
      : 'option-card';
    const bubble = document.createElement('span');
    bubble.className = 'option-card__bubble';
    bubble.textContent = item.label;
    const textSpan = document.createElement('span');
    textSpan.className = 'option-card__text';
    textSpan.appendChild(renderInlineMathToFragment(item.text));
    card.appendChild(bubble);
    card.appendChild(textSpan);
    if (item.isPicked) {
      const tag = document.createElement('span');
      tag.className = 'qshot-picked-tag';
      tag.textContent = '我的作答';
      card.appendChild(tag);
    }
    wrap.appendChild(card);
  }
  return wrap;
}

function resolveStageBackground(): string {
  const rootStyle = window.getComputedStyle(document.documentElement);
  const bodyStyle = window.getComputedStyle(document.body);
  const candidates = [
    rootStyle.getPropertyValue('--color-canvas').trim(),
    bodyStyle.backgroundColor,
    rootStyle.getPropertyValue('--color-surface').trim(),
  ];
  for (const c of candidates) {
    if (c && c !== 'transparent' && c !== 'rgba(0, 0, 0, 0)') {
      return c;
    }
  }
  return '#FAF6EC';
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const safeName = filename.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 96) || 'question-snapshot.png';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName.endsWith('.png') ? safeName : `${safeName}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function buildCaptureStage(payload: QuestionScreenshotPayload): {
  hostEl: HTMLDivElement;
  stageEl: HTMLDivElement;
  bgColor: string;
} {
  const bgColor = resolveStageBackground();
  const hostEl = document.createElement('div');
  hostEl.className = 'qshot-offscreen-host';
  hostEl.setAttribute('aria-hidden', 'true');

  // Match readable card width on desktop while preventing overly narrow mobile crops
  const sourceWidth = payload.stemSourceEl?.getBoundingClientRect().width ?? 760;
  const targetWidth = Math.round(Math.min(840, Math.max(680, sourceWidth + 48)));

  const stageEl = document.createElement('div');
  stageEl.className = 'qshot-stage';
  stageEl.style.width = `${targetWidth}px`;
  stageEl.style.backgroundColor = bgColor;

  // 1. Header badge row
  if (payload.metaBadges.length > 0) {
    const head = document.createElement('div');
    head.className = 'qshot-head';
    for (const b of payload.metaBadges) {
      if (!b.text.trim()) continue;
      const span = document.createElement('span');
      span.className = b.tone && b.tone !== 'default' ? `badge badge--${b.tone}` : 'badge';
      span.textContent = b.text;
      head.appendChild(span);
    }
    stageEl.appendChild(head);
  }

  // 2. Optional Title
  if (payload.titleSourceEl) {
    const titleClone = cloneSubtreeForScreenshot(payload.titleSourceEl);
    titleClone.classList.add('qshot-title');
    stageEl.appendChild(titleClone);
  } else if (payload.titleText?.trim()) {
    const h = document.createElement('h2');
    h.className = 'qshot-title';
    h.textContent = payload.titleText.trim();
    stageEl.appendChild(h);
  }

  // 3. Question stem card
  if (payload.stemSourceEl) {
    const stemClone = cloneSubtreeForScreenshot(payload.stemSourceEl);
    stemClone.classList.add('qshot-stem');
    stageEl.appendChild(stemClone);
  }

  // 4. Optional errata callout
  if (payload.errataSourceEl) {
    const errataClone = cloneSubtreeForScreenshot(payload.errataSourceEl);
    stageEl.appendChild(errataClone);
  }

  // 5. Options block (MCQ / Multi-choice)
  if (payload.optionsSourceEl) {
    const optClone = cloneSubtreeForScreenshot(payload.optionsSourceEl);
    optClone.classList.add('qshot-options');
    stageEl.appendChild(optClone);
  } else if (payload.fallbackOptions && payload.fallbackOptions.length > 0) {
    stageEl.appendChild(buildFallbackOptionsNode(payload.fallbackOptions));
  }

  // 6. Explicit "我的作答" section
  const pickedLabels = (payload.selectedDisplayLabels ?? []).filter(Boolean);
  const cleanDraft = (payload.draftText ?? '').trim();
  const cleanLatex = (payload.symbolicLatex ?? '').trim();
  const cleanRating = (payload.selfRatingLabel ?? '').trim();

  if (payload.hasOptions && pickedLabels.length > 0) {
    const bar = document.createElement('div');
    bar.className = 'qshot-answer-summary';
    const label = document.createElement('span');
    label.className = 'badge badge--accent';
    label.textContent = '我的作答';
    const val = document.createElement('strong');
    val.className = 'qshot-answer-summary__val num';
    val.textContent = `已选 ${pickedLabels.join('、')}`;
    bar.appendChild(label);
    bar.appendChild(val);
    stageEl.appendChild(bar);
  } else if (!payload.hasOptions && (cleanDraft || cleanLatex || cleanRating)) {
    const box = document.createElement('div');
    box.className = 'qshot-answer-box';

    const boxHead = document.createElement('div');
    boxHead.className = 'qshot-answer-box__head';
    const badge = document.createElement('span');
    badge.className = 'badge badge--accent';
    badge.textContent = '我的作答';
    boxHead.appendChild(badge);
    if (cleanRating) {
      const rateBadge = document.createElement('span');
      rateBadge.className = 'badge';
      rateBadge.textContent = `自评：${cleanRating}`;
      boxHead.appendChild(rateBadge);
    }
    box.appendChild(boxHead);

    if (cleanDraft) {
      const pre = document.createElement('div');
      pre.className = 'qshot-draft-text';
      pre.textContent = cleanDraft;
      box.appendChild(pre);
    }

    if (cleanLatex) {
      const mathWrap = document.createElement('div');
      mathWrap.className = 'qshot-symbolic-box';
      try {
        mathWrap.innerHTML = katex.renderToString(cleanLatex, {
          displayMode: true,
          throwOnError: false,
          output: 'html',
        });
      } catch {
        mathWrap.textContent = cleanLatex;
      }
      box.appendChild(mathWrap);
    }

    stageEl.appendChild(box);
  }

  // 7. Compact footer
  const footer = document.createElement('div');
  footer.className = 'qshot-footer';
  const left = document.createElement('span');
  left.textContent = payload.footerCaption;
  const right = document.createElement('span');
  right.textContent = '仅含题目、选项与个人作答 · 不含解析';
  footer.appendChild(left);
  footer.appendChild(right);
  stageEl.appendChild(footer);

  hostEl.appendChild(stageEl);
  document.body.appendChild(hostEl);
  return { hostEl, stageEl, bgColor };
}

/**
 * Captures the question stem, options, and user's own attempt (strictly excluding
 * solution/explanation and standard answer keys) as a 2x Retina PNG and writes it
 * directly into the system clipboard for instant Ctrl+V pasting.
 */
export async function captureQuestionToClipboard(
  payload: QuestionScreenshotPayload,
): Promise<ScreenshotResult> {
  if (!payload.stemSourceEl) {
    return {
      ok: false,
      mode: 'error',
      message: '未找到可截图的题目区域，请稍后重试',
    };
  }

  // Build off-screen snapshot stage synchronously inside the click gesture
  const { hostEl, stageEl, bgColor } = buildCaptureStage(payload);

  const renderPngBlob = async (): Promise<Blob> => {
    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
      const [{ domToBlob }, embeddedFontCss] = await Promise.all([
        import('modern-screenshot'),
        buildFastEmbeddedFontCss(stageEl),
      ]);
      const blob = await domToBlob(stageEl, {
        scale: 2,
        type: 'image/png',
        backgroundColor: bgColor,
        font: embeddedFontCss ? { cssText: embeddedFontCss } : false,
        features: {
          copyScrollbar: false,
          removeControlCharacter: true,
          fixSvgXmlDecode: true,
        },
        fetch: {
          requestInit: {
            mode: 'same-origin',
            credentials: 'same-origin',
            cache: 'force-cache',
          },
        },
      });
      if (!blob || blob.size === 0) {
        throw new Error('生成图片数据为空');
      }
      return blob;
    } finally {
      hostEl.remove();
    }
  };

  const blobPromise = renderPngBlob();
  if (payload.forceDownload) {
    try {
      const blob = await blobPromise;
      triggerBlobDownload(blob, payload.fallbackFilename);
      return {
        ok: true,
        mode: 'download',
        message: '已保存题目与作答 PNG 截图，不含解析',
      };
    } catch (err) {
      return {
        ok: false,
        mode: 'error',
        message: `截图生成失败：${err instanceof Error ? err.message : '未知错误'}`,
      };
    }
  }

  const canWriteClipboardImage =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard?.write) &&
    typeof ClipboardItem !== 'undefined';

  if (canWriteClipboardImage) {
    try {
      // Pass Promise<Blob> directly so clipboard.write() runs synchronously within the user gesture
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
      await blobPromise;
      return {
        ok: true,
        mode: 'clipboard',
        message: '已复制题目与作答截图到剪贴板，可直接 Ctrl+V 粘贴',
      };
    } catch {
      // Fallback 1: await resolved Blob for browsers that require a materialized Blob
      try {
        const blob = await blobPromise;
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        return {
          ok: true,
          mode: 'clipboard',
          message: '已复制题目与作答截图到剪贴板，可直接 Ctrl+V 粘贴',
        };
      } catch {
        // Fallback 2: save PNG locally if clipboard image write is blocked by browser policy
        try {
          const blob = await blobPromise;
          triggerBlobDownload(blob, payload.fallbackFilename);
          return {
            ok: true,
            mode: 'download',
            message: '当前页面环境限制写入剪贴板图片，已自动保存 PNG 截图',
          };
        } catch (err) {
          return {
            ok: false,
            mode: 'error',
            message: `截图生成失败：${err instanceof Error ? err.message : '未知错误'}`,
          };
        }
      }
    }
  }

  try {
    const blob = await blobPromise;
    triggerBlobDownload(blob, payload.fallbackFilename);
    return {
      ok: true,
      mode: 'download',
      message: '当前浏览器不支持剪贴板图片写入，已自动保存 PNG 截图',
    };
  } catch (err) {
    return {
      ok: false,
      mode: 'error',
      message: `截图生成失败：${err instanceof Error ? err.message : '未知错误'}`,
    };
  }
}
