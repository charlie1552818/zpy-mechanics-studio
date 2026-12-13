/**
 * Smart plain-text -> inline LaTeX upgrade for math expressions, Greek symbols,
 * isolated physical variables (adjacent to CJK), and numeric quantities.
 *
 * Strictly skips:
 * - Already delimited $...$, $$...$$, \(...\), \[...\], `...`
 * - URLs, file paths, ISO dates (2026-05-16), course codes (8.07, 2.080J, Ph106ab),
 *   section/page tags (P.14-25, §41, Ch.2, Vol.1), hyphenated English words (Born-Infeld),
 *   and common English abbreviations.
 */

const GREEK_MAP: Record<string, string> = {
  'α': '\\alpha',
  'β': '\\beta',
  'γ': '\\gamma',
  'δ': '\\delta',
  'ε': '\\varepsilon',
  'ϵ': '\\epsilon',
  'ζ': '\\zeta',
  'η': '\\eta',
  'θ': '\\theta',
  'ϑ': '\\vartheta',
  'ι': '\\iota',
  'κ': '\\kappa',
  'λ': '\\lambda',
  'μ': '\\mu',
  'ν': '\\nu',
  'ξ': '\\xi',
  'π': '\\pi',
  'ρ': '\\rho',
  'σ': '\\sigma',
  'ς': '\\varsigma',
  'τ': '\\tau',
  'υ': '\\upsilon',
  'φ': '\\varphi',
  'ϕ': '\\phi',
  'χ': '\\chi',
  'ψ': '\\psi',
  'ω': '\\omega',
  'Γ': '\\Gamma',
  'Δ': '\\Delta',
  'Θ': '\\Theta',
  'Λ': '\\Lambda',
  'Ξ': '\\Xi',
  'Π': '\\Pi',
  'Σ': '\\Sigma',
  'Φ': '\\Phi',
  'Ψ': '\\Psi',
  'Ω': '\\Omega',
  'ℏ': '\\hbar',
  '∂': '\\partial',
  '∇': '\\nabla',
  '∞': '\\infty',
  '∫': '\\int',
  '∮': '\\oint',
  '∑': '\\sum',
  '∏': '\\prod',
  '±': '\\pm',
  '∓': '\\mp',
  '×': '\\times',
  '÷': '\\div',
  '≤': '\\le',
  '≥': '\\ge',
  '≈': '\\approx',
  '≠': '\\ne',
  '≡': '\\equiv',
  '∝': '\\propto',
  '⊕': '\\oplus',
  '⊗': '\\otimes',
  '⊥': '\\perp',
  '∥': '\\parallel',
  '→': '\\to',
  '←': '\\leftarrow',
  '↔': '\\leftrightarrow',
  '⇒': '\\Rightarrow',
  '⇔': '\\Leftrightarrow',
  '∀': '\\forall',
  '∃': '\\exists',
  '∈': '\\in',
  '∉': '\\notin',
  '⊂': '\\subset',
  '⊆': '\\subseteq',
  '∪': '\\cup',
  '∩': '\\cap',
  '⟨': '\\langle',
  '⟩': '\\rangle',
  '−': '-',
  '·': '\\cdot',
  '°': '^\\circ',
};

const SUP_MAP: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁺': '+', '⁻': '-', 'ⁿ': 'n', 'ⁱ': 'i', '⊥': '\\perp',
};

const SUB_MAP: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  '₊': '+', '₋': '-', 'ᵢ': 'i', 'ⱼ': 'j', 'ₙ': 'n', 'ₘ': 'm', 'ₓ': 'x',
};

const NON_MATH_ABBREV = new Set([
  'PDF', 'SVG', 'PNG', 'JPG', 'URL', 'API', 'UI', 'UX', 'CDN', 'PWA', 'HTML', 'CSS', 'JS', 'TS',
  'MIT', 'ETH', 'OCW', 'MOE', 'ZPY', 'YAU', 'HIT', 'USTC', 'PKU', 'THU', 'SJTU', 'ZJU', 'NJU',
  'QFT', 'GR', 'QM', 'EM', 'ED', 'CM', 'SM', 'ODE', 'PDE', 'WKB', 'BEC', 'LSZ', 'ISCO', 'LRL',
  'FBD', 'DOF', 'SRS', 'MCQ', 'CAS', 'RGB', 'DPI', 'FFT', 'RK', 'OK', 'ID', 'VS', 'PS', 'HW',
  'HS', 'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'XI', 'XII', 'IC', 'A4', '3D', '2D', '1D',
  'SI', 'CGS', 'ASCII', 'UTF', 'JSON', 'MD', 'TEX', 'AI', 'ML', 'LLM', 'GPT', 'KB', 'MB', 'GB',
  'MPa', 'GPa', 'kPa', 'Pa', 'kN', 'Nm', 'Hz', 'kHz', 'MHz', 'GHz', 'eV', 'MeV', 'GeV', 'TeV',
  'rad', 'deg', 'mol', 'kg', 'cm', 'mm', 'km', 'ms', 'ns', 'min', 'max', 'sin', 'cos', 'tan',
  'cot', 'sec', 'csc', 'ln', 'log', 'exp', 'det', 'tr', 'Tr', 'Re', 'Im', 'div', 'curl', 'grad',
  'const', 'Ch', 'Fig', 'Eq', 'Vol', 'No', 'Ref', 'Sec', 'Ex', 'Thm', 'Pr', 'Pt', 'Part', 'Lec',
  'Ctrl', 'Esc', 'Alt', 'Tab', 'Shift', 'Cmd', 'Mac', 'Win', 'iOS', 'QR', 'TOC', 'OCR', 'SW',
]);

function mapGreekChars(input: string): string {
  let out = '';
  for (const ch of input) {
    if (GREEK_MAP[ch]) {
      const cmd = GREEK_MAP[ch];
      out += cmd.startsWith('\\') ? `${cmd} ` : cmd;
    } else {
      out += ch;
    }
  }
  return out;
}

/** Convert a plain ASCII/Unicode math snippet to clean KaTeX source */
export function unicodeMathToLatex(raw: string): string {
  let s = raw.trim();
  // Combining overdot: q̇ -> \dot{q}, ẍ -> \ddot{x}
  s = s.replace(/([A-Za-zα-ωΑ-Ω])\u0307/g, (_, ch) => `\\dot{${GREEK_MAP[ch] ?? ch}}`);
  s = s.replace(/([A-Za-zα-ωΑ-Ω])\u0308/g, (_, ch) => `\\ddot{${GREEK_MAP[ch] ?? ch}}`);
  // Unicode √(...) -> \sqrt{...}
  s = s.replace(/√\(([^()]+)\)/g, '\\sqrt{$1}');
  s = s.replace(/√([A-Za-z0-9α-ωΑ-Ω]+)/g, '\\sqrt{$1}');
  // Multi-char Unicode superscripts like ⁻¹ or ²³
  s = s.replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿⁱ]+)/g, (m) => {
    const inner = Array.from(m).map((c) => SUP_MAP[c] ?? c).join('');
    return `^{${inner}}`;
  });
  // Multi-char Unicode subscripts like ₁₂
  s = s.replace(/([₀₁₂₃₄₅₆₇₈₉₊₋ᵢⱼₙₘₓ]+)/g, (m) => {
    const inner = Array.from(m).map((c) => SUB_MAP[c] ?? c).join('');
    return `_{${inner}}`;
  });
  // ASCII multi-char subscript like I_eff, μ_s, r_min, a_C, F_cr, M_r3, F_μν, T_ij
  s = s.replace(/([A-Za-zα-ωΑ-ΩΔ∂∇])_([A-Za-z0-9α-ωΑ-Ω]{2,6})(?![A-Za-z0-9α-ωΑ-Ω])/g, (_, base, sub) => {
    const subLatex = /^[a-z]{3,}$/.test(sub)
      ? `\\mathrm{${sub}}`
      : mapGreekChars(sub).trim();
    return `${base}_{${subLatex}}`;
  });
  // Single-char Greek subscript like x_μ or F_α -> brace cleanly
  s = s.replace(/([A-Za-zα-ωΑ-ΩΔ∂∇])_([α-ωΑ-Ω])/g, (_, base, sub) => `${base}_{${mapGreekChars(sub).trim()}}`);
  // ASCII ^(...) -> ^{...}
  s = s.replace(/\^\(([^()]+)\)/g, '^{$1}');
  // ASCII ^⊥ -> ^{\perp}
  s = s.replace(/\^⊥/g, '^{\\perp}');
  // Common math operators
  s = s.replace(/\b(sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|arcsin|arccos|arctan|ln|log|exp|det|lim|min|max)\b/g, '\\$1');
  s = s.replace(/\bconst\b/g, '\\mathrm{const}');
  // Physical units like rad/s, m/s^2, m/s
  s = s.replace(/\b(rad\/s|m\/s|kg·m|N·m|J\/K)\b/g, '\\,\\mathrm{$1}');
  // Map remaining Unicode Greek & operators
  s = mapGreekChars(s);
  // Escape unescaped %
  s = s.replace(/(?<!\\)%/g, '\\%');
  return s.replace(/\s{2,}/g, ' ').trim();
}

export type AutoToken =
  | { kind: 'text'; val: string }
  | { kind: 'math'; val: string };

const GREEK_CHAR = 'αβγδεϵζηθϑικλμνξπρσςτυφϕχψωΓΔΘΛΞΠΣΦΨΩℏ∂∇∞∫∮∑∏√±∓×÷≤≥≈≠≡∝⊕⊗⊥∥→←↔⇒⇔∀∃∈∉⊂⊆∪∩';
const SUP_CHAR = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿⁱ';
const SUB_CHAR = '₀₁₂₃₄₅₆₇₈₉₊₋ᵢⱼₙₘₓ';

// Protected non-math spans that must stay plain text
const PROTECTED_RE =
  /https?:\/\/\S+|www\.\S+|\b\d{4}-\d{1,2}-\d{1,2}\b|\b[A-Za-z0-9_-]+\.(?:pdf|svg|png|jpg|webp|json|tsx?|css|md|html)\b|\b(?:MIT|Ph|Phys|Physics|Ch|Sec|Vol|Fig|Figure|Eq|No|Part|Lec|Session|Problem|Exercise|Sheet|Quiz|PS|PSet|HW|Tab|Module|Step)\s*\.?\s*\d+(?:[.\-–—]\d+)?[A-Za-z]?\b|\bP\.\s*\d+(?:[–\-]\d+)?\b|§\s*\d+(?:\.\d+)?|¶\s*\d+|\bv\d+(?:\.\d+)*\b|\bCtrl\s*\+?\s*[A-Za-z]\b|⌘\s*[A-Za-z]|\b[A-Za-z]{2,}(?:-[A-Za-z]{2,})+\b|\b(?:rad|m|cm|mm|km|kg|N|kN|Pa|MPa|GPa|Hz)\/(?:s|m|kg|K|mol)(?:[²³]|\^[23])?\b/g;

// Sub-piece for a math factor (e.g. a_C, 2ω, (μl)^2, √(M^2+T^2), EI, mg, det(K − ω²M))
const FACTOR =
  `(?:(?:det|sin|cos|tan|ln|exp|Re|Im|Tr)\\s*\\([^()\\n]{1,32}\\)|√\\([^()\\n]{1,28}\\)|√[A-Za-z0-9${GREEK_CHAR}]+|\\([^()\\n]{1,24}\\)(?:\\^[0-9A-Za-z\\{\\}]+|[${SUP_CHAR}]+)?|(?:\\d+(?:\\.\\d+)?)?[A-Za-z${GREEK_CHAR}](?:[A-Za-z${GREEK_CHAR}]?)(?:_[A-Za-z0-9${GREEK_CHAR}${SUB_CHAR}]+|\\^(?:\\{[^{}\\n]{1,16}\\}|\\([^()\\n]{1,16}\\)|[A-Za-z0-9${GREEK_CHAR}⊥±\\-]+)|[${SUP_CHAR}${SUB_CHAR}]+|\\u0307|\\u0308)*|\\d+(?:\\.\\d+)?)`;

// Match rich inline math/symbol/number tokens inside an unprotected plain-text slice
const AUTO_MATH_RE = new RegExp(
  [
    // 1. Explicit math equations/relations/products with =, ≈, ≠, ≤, ≥, ×, ÷, ±, → (word-bounded so Born-Infeld & rad/s NEVER match!)
    `(?<![A-Za-z0-9])${FACTOR}(?:\\s*(?:[=≈≠≤≥<>±∓×÷→←↔⇒⇔∝⊕⊗]|(?<=\\s)[+\\-−/](?=\\s)|/)\\s*${FACTOR})+(?![A-Za-z0-9])`,
    // 2. Radical expressions √(...) or √x
    `√\\([^()\\n]{1,30}\\)|√[A-Za-z0-9${GREEK_CHAR}]+`,
    // 3. Subscripted or superscripted identifier (F_μν, K_d, δ^⊥, φ⁴, a_C, μ_s, ω², m₁, r_0, x^2, 1/r^2, e^{-βE})
    `(?<![A-Za-z0-9])(?:\\d+/)?[A-Za-z${GREEK_CHAR}](?:_[A-Za-z0-9${GREEK_CHAR}\\{][A-Za-z0-9${GREEK_CHAR}\\}]*|\\^(?:\\{[^{}\\n]{1,18}\\}|\\([^()\\n]{1,16}\\)|[A-Za-z0-9${GREEK_CHAR}⊥±+\\-]+)|[${SUP_CHAR}${SUB_CHAR}]+|\\u0307|\\u0308)+(?![A-Za-z0-9])`,
    // 4. Lie groups & single-letter function calls: O(N), SU(2), SO(3), U(1), E(r), V(x), M(x), f(x)
    `(?<![A-Za-z0-9])(?:(?:SU|SO|SL|GL|Sp|O|U)\\([0-9A-Za-z,]+\\)|[A-Za-z](?:_[A-Za-z0-9]+)?\\([A-Za-z0-9${GREEK_CHAR},\\s+\\-−]{1,12}\\))(?![A-Za-z0-9])`,
    // 5. Greek letters & math operators (including 2θ, ΔT)
    `(?:\\d+(?:\\.\\d+)?)?[${GREEK_CHAR}]+(?:[°])?`,
    // 6. Standalone numbers, fractions, percentages, angles
    `(?<![A-Za-z0-9_])[+-]?\\d+(?:\\.\\d+)?(?:/\\d+(?:\\.\\d+)?)?(?:[%°])?(?![A-Za-z0-9_])`,
    // 7. Isolated single Latin variable or 2–3 uppercase geometric label (guarded by CJK check below)
    `(?<![A-Za-z0-9])(?:[A-Za-z]|[A-Z]{2,3})(?![A-Za-z0-9])`,
  ].join('|'),
  'g',
);

const CJK_BOUNDARY = /[\u4e00-\u9fff，。、；：（）「」【】《》！？]/;

/**
 * Splits a plain-text segment (already outside $...$, `...`, etc.) into
 * normal text and auto-upgraded inline KaTeX tokens.
 */
export function tokenizeAutoMath(segment: string): AutoToken[] {
  if (!segment || segment.length === 0) return [];
  const hasCjk = /[\u4e00-\u9fff]/.test(segment);

  const protectedRanges: Array<[number, number]> = [];
  PROTECTED_RE.lastIndex = 0;
  let pm: RegExpExecArray | null;
  while ((pm = PROTECTED_RE.exec(segment)) !== null) {
    protectedRanges.push([pm.index, pm.index + pm[0].length]);
  }
  const isProtected = (start: number, end: number) =>
    protectedRanges.some(([ps, pe]) => start < pe && end > ps);

  const out: AutoToken[] = [];
  let cursor = 0;
  AUTO_MATH_RE.lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = AUTO_MATH_RE.exec(segment)) !== null) {
    const start = m.index;
    const raw = m[0];
    const end = start + raw.length;
    if (isProtected(start, end)) continue;

    // Never turn pure English slash pairs like "and/or", "on/off", "step/barrier" into math!
    if (/^[A-Za-z]{2,}\/[A-Za-z]{2,}$/.test(raw)) continue;
    // Never turn pure English hyphenated pairs like "a - b" unless single letters or math symbols
    if (/^[A-Za-z]{2,}\s*[-−]\s*[A-Za-z]{2,}$/.test(raw) && !raw.includes('=')) continue;

    // Guard single Latin letters or 2-3 uppercase letters:
    // ONLY auto-wrap if bounded by CJK characters (ignoring spaces!)
    if (/^[A-Za-z]{1,3}$/.test(raw)) {
      if (NON_MATH_ABBREV.has(raw) || NON_MATH_ABBREV.has(raw.toUpperCase())) continue;
      if (!hasCjk) continue;
      const beforeNonSpace = segment.slice(0, start).trimEnd().slice(-1);
      const afterNonSpace = segment.slice(end).trimStart().slice(0, 1);
      if (!CJK_BOUNDARY.test(beforeNonSpace) && !CJK_BOUNDARY.test(afterNonSpace)) continue;
      // Don't wrap Roman volume/part I right inside （I·第8版） or Part I / Vol I / QFT I
      if (raw === 'I' && (/[（(《·\s]$/.test(beforeNonSpace) && /[·）)》]/.test(afterNonSpace))) continue;
      // Don't wrap choice option letters right after 选/项/答案/第
      if (/^[A-D]$/.test(raw) && /[选项答案第]$/.test(segment.slice(0, start).trimEnd())) continue;
    }

    // Skip bare punctuation/operators that aren't standalone formulas
    if (raw === '·' || raw === '−' || raw === '-' || raw === '+' || raw === '/') continue;

    // Skip list numbering at start of English line (e.g. "1. Derive...")
    if (/^\d+$/.test(raw) && start === 0 && /^\.\s/.test(segment.slice(end))) continue;
    // Skip calendar years like 2026年, 2027届, (2021)
    if (/^(?:19|20)\d{2}$/.test(raw)) {
      const nextCh = segment.slice(end).trimStart().slice(0, 1);
      const prevCh = segment.slice(0, start).trimEnd().slice(-1);
      if (nextCh === '年' || nextCh === '届' || (prevCh === '(' && nextCh === ')')) continue;
    }

    if (start > cursor) {
      out.push({ kind: 'text', val: segment.slice(cursor, start) });
    }
    out.push({ kind: 'math', val: unicodeMathToLatex(raw) });
    cursor = end;
  }

  if (cursor < segment.length) {
    out.push({ kind: 'text', val: segment.slice(cursor) });
  }
  return out;
}
