import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, Compass } from 'lucide-react';
import { SITE_CONFIG } from '../data/siteConfig';

export interface YauTrackEntry {
  appId: string;
  shortLabel: string;
  fullLabel: string;
  awardName: string;
  url: string;
}

export const YAU_TRACKS: YauTrackEntry[] = [
  {
    appId: 'yau-mathphys-studio',
    shortLabel: '数学物理',
    fullLabel: '丘赛 · 数学物理 · 外尔奖',
    awardName: '赫尔曼·外尔奖',
    url: 'https://charlie1552818.github.io/yau-mathphys-studio/',
  },
  {
    appId: 'yau-applied-studio',
    shortLabel: '应用计算数学',
    fullLabel: '丘赛 · 应用与计算数学 · 林家翘奖',
    awardName: '林家翘奖',
    url: 'https://charlie1552818.github.io/yau-applied-studio/',
  },
  {
    appId: 'yau-analysis-studio',
    shortLabel: '分析与微分方程',
    fullLabel: '丘赛 · 分析与微分方程 · 华罗庚奖',
    awardName: '华罗庚奖',
    url: 'https://charlie1552818.github.io/yau-analysis-studio/',
  },
  {
    appId: 'yau-probstat-studio',
    shortLabel: '概率与统计',
    fullLabel: '丘赛 · 概率与统计 · 许宝騄奖',
    awardName: '许宝騄奖',
    url: 'https://charlie1552818.github.io/yau-probstat-studio/',
  },
];

function buildTrackHref(baseUrl: string, view?: string): string {
  if (!view || view === 'framework') return baseUrl;
  return `${baseUrl}?view=${encodeURIComponent(view)}`;
}

export function YauTrackHeroBar() {
  const isZpy = SITE_CONFIG.appId === 'zpy-mechanics-studio';
  return (
    <nav className="yau-track-bar no-print" aria-label="周培源力学与丘赛四科工作台切换">
      <span className="yau-track-bar__label">
        <Compass size={13} aria-hidden="true" />
        <span>竞赛工作台联动：</span>
      </span>
      <div className="yau-track-bar__links">
        <a
          href="https://charlie1552818.github.io/zpy-mechanics-studio/"
          className={isZpy ? 'yau-track-pill yau-track-pill--active' : 'yau-track-pill yau-track-pill--sister'}
          aria-current={isZpy ? 'page' : undefined}
          title="周培源全国大学生力学竞赛工作台"
        >
          <span>周培源力学</span>
          {!isZpy && <ArrowUpRight size={11} aria-hidden="true" />}
        </a>
        {YAU_TRACKS.map((t) => {
          const active = t.appId === SITE_CONFIG.appId;
          return (
            <a
              key={t.appId}
              href={t.url}
              className={active ? 'yau-track-pill yau-track-pill--active' : 'yau-track-pill'}
              aria-current={active ? 'page' : undefined}
              title={`切换至「${t.fullLabel}」备考工作台`}
            >
              <span>丘赛·{t.shortLabel}</span>
              {!active && <ArrowUpRight size={11} aria-hidden="true" />}
            </a>
          );
        })}
      </div>
    </nav>
  );
}

export function YauTrackPopoverButton({ activeView }: { activeView: string }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const isZpy = SITE_CONFIG.appId === 'zpy-mechanics-studio';

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="yau-track-pop-wrap" ref={wrapRef}>
      <button
        type="button"
        className="yau-track-pop-btn"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="切换至丘成桐数学竞赛四科工作台"
        title="一键切换周培源力学与丘赛四科工作台"
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && (
        <div className="yau-track-pop" role="menu" aria-label="竞赛多方向工作台切换菜单">
          <div className="yau-track-pop__head">力学竞赛</div>
          <a
            role="menuitem"
            href={buildTrackHref('https://charlie1552818.github.io/zpy-mechanics-studio/', activeView)}
            className={isZpy ? 'yau-track-pop__item yau-track-pop__item--active' : 'yau-track-pop__item'}
            onClick={() => setOpen(false)}
          >
            <span className="yau-track-pop__name">周培源力学工作台</span>
            <span className="yau-track-pop__sub">{isZpy ? '当前站' : '力学竞赛'}</span>
          </a>
          <div className="yau-track-pop__sep" />
          <div className="yau-track-pop__head">丘赛自动化对口四科</div>
          {YAU_TRACKS.map((t) => {
            const active = t.appId === SITE_CONFIG.appId;
            return (
              <a
                key={t.appId}
                role="menuitem"
                href={buildTrackHref(t.url, activeView)}
                className={active ? 'yau-track-pop__item yau-track-pop__item--active' : 'yau-track-pop__item'}
                onClick={() => setOpen(false)}
              >
                <span className="yau-track-pop__name">{t.shortLabel}</span>
                <span className="yau-track-pop__sub">{active ? '当前站' : t.awardName}</span>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
