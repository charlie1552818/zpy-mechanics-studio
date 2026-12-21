import { SITE_CONFIG } from '../data/siteConfig';

export type StudioAppId =
  | 'zpy-mechanics-studio'
  | 'yau-mathphys-studio'
  | 'yau-applied-studio'
  | 'yau-analysis-studio'
  | 'yau-probstat-studio';

export interface StudioMeta {
  appId: StudioAppId;
  shortName: string;
  fullName: string;
  baseUrl: string;
  tone: 'accent' | 'info' | 'success' | 'warning';
}

export const STUDIO_DIRECTORY: Record<StudioAppId, StudioMeta> = {
  'zpy-mechanics-studio': {
    appId: 'zpy-mechanics-studio',
    shortName: '周培源力学',
    fullName: '周培源力学工作台',
    baseUrl: 'https://charlie1552818.github.io/zpy-mechanics-studio/',
    tone: 'warning',
  },
  'yau-mathphys-studio': {
    appId: 'yau-mathphys-studio',
    shortName: '丘赛 · 数学物理',
    fullName: '丘赛数学物理工作台',
    baseUrl: 'https://charlie1552818.github.io/yau-mathphys-studio/',
    tone: 'accent',
  },
  'yau-analysis-studio': {
    appId: 'yau-analysis-studio',
    shortName: '丘赛 · 分析与微方',
    fullName: '丘赛分析与微分方程工作台',
    baseUrl: 'https://charlie1552818.github.io/yau-analysis-studio/',
    tone: 'info',
  },
  'yau-applied-studio': {
    appId: 'yau-applied-studio',
    shortName: '丘赛 · 应用计算',
    fullName: '丘赛应用与计算数学工作台',
    baseUrl: 'https://charlie1552818.github.io/yau-applied-studio/',
    tone: 'success',
  },
  'yau-probstat-studio': {
    appId: 'yau-probstat-studio',
    shortName: '丘赛 · 概率统计',
    fullName: '丘赛概率与统计工作台',
    baseUrl: 'https://charlie1552818.github.io/yau-probstat-studio/',
    tone: 'warning',
  },
};

export interface CrossSiteLinkItem {
  targetSite: StudioAppId;
  targetKind: 'problem' | 'card' | 'mockbank';
  targetId: string;
  targetPaperId?: number;
  targetQuestionIdx?: number;
  targetTitle: string;
  relationBadge: string;
  whyHelpful: string;
}

export interface CrossSiteReturnState {
  fromSite: string;
  fromLabel: string;
  fromUrl: string;
  savedAt: number;
}

const ALLOWED_ORIGIN_PREFIX = 'https://charlie1552818.github.io/';
const RETURN_STORAGE_KEY = `${SITE_CONFIG.appId}-cross-return-v1`;

export function isSafeStudioUrl(url: string): boolean {
  return url.startsWith(ALLOWED_ORIGIN_PREFIX) && url.length <= 600;
}

export function buildCurrentOriginUrl(overrideParams?: Record<string, string | number | undefined>): string {
  const appId = SITE_CONFIG.appId as StudioAppId;
  const base = STUDIO_DIRECTORY[appId]?.baseUrl ?? `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams(window.location.search);
  params.delete('fromSite');
  params.delete('fromLabel');
  params.delete('fromUrl');
  if (overrideParams) {
    for (const [k, v] of Object.entries(overrideParams)) {
      if (v === undefined || v === '') params.delete(k);
      else params.set(k, String(v));
    }
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function buildCrossSiteHref(
  item: CrossSiteLinkItem,
  originLabel: string,
  originUrlOverride?: string,
): string {
  const targetMeta = STUDIO_DIRECTORY[item.targetSite];
  const originMeta = STUDIO_DIRECTORY[SITE_CONFIG.appId as StudioAppId];
  const fromSite = originMeta?.shortName ?? SITE_CONFIG.brandTitle;
  const fromUrl = originUrlOverride ?? buildCurrentOriginUrl();

  const params = new URLSearchParams();
  if (item.targetKind === 'problem') {
    params.set('view', 'problems');
    params.set('problem', item.targetId);
    params.set('mode', 'guided');
  } else if (item.targetKind === 'card') {
    params.set('view', 'knowledge');
    params.set('card', item.targetId);
  } else {
    params.set('view', 'mockbank');
    if (item.targetPaperId !== undefined) params.set('paper', String(item.targetPaperId));
    if (item.targetQuestionIdx !== undefined) params.set('q', String(item.targetQuestionIdx));
  }
  params.set('fromSite', fromSite);
  params.set('fromLabel', originLabel.slice(0, 72));
  params.set('fromUrl', fromUrl);

  return `${targetMeta.baseUrl}?${params.toString()}`;
}

export function captureIncomingCrossSiteReturn(): CrossSiteReturnState | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromSite = params.get('fromSite')?.trim();
    const fromLabel = params.get('fromLabel')?.trim();
    const fromUrl = params.get('fromUrl')?.trim();
    if (fromSite && fromUrl && isSafeStudioUrl(fromUrl)) {
      const payload: CrossSiteReturnState = {
        fromSite: fromSite.slice(0, 32),
        fromLabel: (fromLabel || '原题页面').slice(0, 80),
        fromUrl,
        savedAt: Date.now(),
      };
      window.sessionStorage.setItem(RETURN_STORAGE_KEY, JSON.stringify(payload));
      return payload;
    }
    const raw = window.sessionStorage.getItem(RETURN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CrossSiteReturnState>;
    if (
      parsed.fromSite &&
      parsed.fromUrl &&
      isSafeStudioUrl(parsed.fromUrl) &&
      typeof parsed.savedAt === 'number' &&
      Date.now() - parsed.savedAt < 6 * 60 * 60 * 1000
    ) {
      return {
        fromSite: parsed.fromSite,
        fromLabel: parsed.fromLabel || '原题页面',
        fromUrl: parsed.fromUrl,
        savedAt: parsed.savedAt,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function clearStoredCrossSiteReturn(): void {
  try {
    window.sessionStorage.removeItem(RETURN_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
