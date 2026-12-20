import { useEffect, useRef, useState } from 'react';
import { Clock, Moon, Sun, Sunset, Waves } from 'lucide-react';

export type ResolvedTheme = 'light' | 'coast' | 'coast-night' | 'dark';
export type ThemePref = 'auto' | ResolvedTheme;

export interface ThemeOptionMeta {
  id: ThemePref;
  label: string;
  desc: string;
  swatchBg: string;
  swatchInk: string;
}

export const THEME_OPTIONS: ThemeOptionMeta[] = [
  {
    id: 'auto',
    label: '跟随北京时间',
    desc: '06–15 白天 · 15–18 海岸 · 18–22 海岸夜 · 22–06 黑夜',
    swatchBg: 'linear-gradient(135deg, #FAF6EC 0%, #E6EFF4 48%, #142334 52%, #141311 100%)',
    swatchInk: '#1B1A17',
  },
  {
    id: 'light',
    label: '白天 · 暖纸',
    desc: '经典暖纸黑墨，长时间精读护眼',
    swatchBg: '#FAF6EC',
    swatchInk: '#1B1A17',
  },
  {
    id: 'coast',
    label: '海岸 · 清润',
    desc: '清冷海盐蓝纸，午后高对比清爽阅读',
    swatchBg: '#EEF5F9',
    swatchInk: '#0E5A7A',
  },
  {
    id: 'coast-night',
    label: '海岸夜 · 深海',
    desc: '傍晚深海靛蓝，低眩光柔和过渡',
    swatchBg: '#142334',
    swatchInk: '#76C1EE',
  },
  {
    id: 'dark',
    label: '直角黑夜 · 暖炭',
    desc: '深夜暖炭深底，减少蓝光刺激',
    swatchBg: '#1C1A17',
    swatchInk: '#F2EDE2',
  },
];

export function getBeijingHour(now = new Date()): number {
  return (now.getUTCHours() + 8) % 24;
}

export function resolveThemeByBeijingTime(now = new Date()): ResolvedTheme {
  const h = getBeijingHour(now);
  if (h >= 6 && h < 15) return 'light';
  if (h >= 15 && h < 18) return 'coast';
  if (h >= 18 && h < 22) return 'coast-night';
  return 'dark';
}

export function resolveEffectiveTheme(pref: ThemePref, now = new Date()): ResolvedTheme {
  return pref === 'auto' ? resolveThemeByBeijingTime(now) : pref;
}

export function detectInitialThemePref(storageKey: string): ThemePref {
  try {
    const saved = window.localStorage.getItem(storageKey);
    if (
      saved === 'auto' ||
      saved === 'light' ||
      saved === 'coast' ||
      saved === 'coast-night' ||
      saved === 'dark'
    ) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export function themeLabelZh(t: ResolvedTheme): string {
  if (t === 'coast') return '海岸';
  if (t === 'coast-night') return '海岸夜';
  if (t === 'dark') return '直角黑夜';
  return '白天';
}

interface Props {
  pref: ThemePref;
  resolved: ResolvedTheme;
  onChangePref: (next: ThemePref) => void;
}

export function ThemeSwitcherPopover({ pref, resolved, onChangePref }: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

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

  const bjHour = getBeijingHour();
  const Icon =
    resolved === 'coast'
      ? Waves
      : resolved === 'coast-night'
        ? Sunset
        : resolved === 'dark'
          ? Moon
          : Sun;

  return (
    <div className="theme-pop-wrap" ref={wrapRef}>
      <button
        type="button"
        className="icon-btn theme-trigger-btn"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`切换主题配色（当前：${pref === 'auto' ? `自动·${themeLabelZh(resolved)}` : themeLabelZh(resolved)}）`}
        title={`主题配色：${pref === 'auto' ? `北京时间自动（当前 ${themeLabelZh(resolved)}）` : themeLabelZh(resolved)}`}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon size={16} aria-hidden="true" />
      </button>

      {open && (
        <div className="theme-pop" role="menu" aria-label="四档时间感知主题配色菜单">
          <div className="theme-pop__head">
            <span>主题配色 · 北京时间 {String(bjHour).padStart(2, '0')}:00</span>
          </div>
          {THEME_OPTIONS.map((opt) => {
            const active = pref === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={active ? 'theme-pop__item theme-pop__item--active' : 'theme-pop__item'}
                onClick={() => {
                  onChangePref(opt.id);
                  setOpen(false);
                }}
              >
                <span
                  className="theme-pop__swatch"
                  style={{ background: opt.swatchBg, borderColor: opt.swatchInk }}
                  aria-hidden="true"
                />
                <span className="theme-pop__text">
                  <strong className="theme-pop__label">
                    {opt.id === 'auto' && <Clock size={12} aria-hidden="true" />}
                    <span>{opt.label}</span>
                  </strong>
                  <span className="theme-pop__desc">
                    {opt.id === 'auto' ? `当前自动匹配：${themeLabelZh(resolved)}` : opt.desc}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
