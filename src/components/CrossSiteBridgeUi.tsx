import { ArrowLeft, ArrowUpRight, Compass, ExternalLink, X } from 'lucide-react';
import { RichInline } from './RichExamContent';
import {
  STUDIO_DIRECTORY,
  buildCrossSiteHref,
  type CrossSiteLinkItem,
  type CrossSiteReturnState,
} from '../utils/crossSiteBridge';

const KIND_LABEL: Record<CrossSiteLinkItem['targetKind'], string> = {
  problem: '真题精讲',
  card: '考点精读',
  mockbank: '在线原卷',
};

export function CrossSiteReturnBanner({
  returnState,
  onDismiss,
}: {
  returnState: CrossSiteReturnState | null;
  onDismiss: () => void;
}) {
  if (!returnState) return null;
  return (
    <div className="cross-return-bar no-print" role="region" aria-label="跨站关联学习返回条">
      <div className="cross-return-bar__info">
        <span className="badge badge--accent">来自 {returnState.fromSite}</span>
        <span className="cross-return-bar__label" title={returnState.fromLabel}>
          <RichInline text={returnState.fromLabel} />
        </span>
      </div>
      <div className="btn-group">
        <a
          href={returnState.fromUrl}
          className="btn btn--primary btn--xs"
          onClick={() => onDismiss()}
        >
          <ArrowLeft size={13} aria-hidden="true" />
          <span>返回原题继续</span>
        </a>
        <button
          type="button"
          className="icon-btn icon-btn--xs"
          aria-label="关闭返回提示条"
          title="关闭返回提示条"
          onClick={onDismiss}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function CrossSiteSupportPanel({
  items,
  originLabel,
  originUrlOverride,
  heading = '跨方向丘赛知识与真题支撑',
  compact = false,
}: {
  items: CrossSiteLinkItem[];
  originLabel: string;
  originUrlOverride?: string;
  heading?: string;
  compact?: boolean;
}) {
  if (!items || items.length === 0) return null;

  return (
    <section
      className={compact ? 'cross-support-box cross-support-box--compact no-print' : 'cross-support-box no-print'}
      aria-label={heading}
    >
      <div className="cross-support-box__head">
        <div className="cross-support-box__title-row">
          <Compass size={15} aria-hidden="true" />
          <strong>{heading}</strong>
          <span className="badge badge--info num">{items.length} 项直达联动</span>
        </div>
        <span className="cross-support-box__hint">
          跳转至关联丘赛站点查看对应定理或真题，完成后点顶部按钮一键返回原题
        </span>
      </div>

      <div className="cross-support-list">
        {items.map((item, idx) => {
          const siteMeta = STUDIO_DIRECTORY[item.targetSite];
          const href = buildCrossSiteHref(item, originLabel, originUrlOverride);
          return (
            <div key={`${item.targetSite}-${item.targetKind}-${item.targetId}-${idx}`} className="cross-support-item">
              <div className="cross-support-item__body">
                <div className="badge-row">
                  <span className={`badge badge--${siteMeta.tone} badge--xs`}>{siteMeta.shortName}</span>
                  <span className="badge badge--xs">{KIND_LABEL[item.targetKind]}</span>
                  <span className="badge badge--xs">{item.relationBadge}</span>
                </div>
                <div className="cross-support-item__title">
                  <RichInline text={item.targetTitle} />
                </div>
                <p className="cross-support-item__why">
                  <RichInline text={item.whyHelpful} />
                </p>
              </div>
              <div className="cross-support-item__actions">
                <a
                  href={href}
                  className="btn btn--secondary btn--xs"
                  title={`前往「${siteMeta.fullName}」查看并保留一键返回原题按钮`}
                >
                  <span>前往学习</span>
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="icon-btn icon-btn--xs"
                  aria-label={`在新标签页打开 ${siteMeta.shortName} 关联项`}
                  title="在新标签页打开"
                >
                  <ExternalLink size={13} aria-hidden="true" />
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
