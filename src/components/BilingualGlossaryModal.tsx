import { useMemo, useState } from 'react';
import { BookMarked, Search, X } from 'lucide-react';
import { BILINGUAL_GLOSSARY } from '../data/glossaryData';
import { RichInline } from './RichExamContent';

interface BilingualGlossaryModalProps {
  open: boolean;
  onClose: () => void;
}

export function BilingualGlossaryModal({ open, onClose }: BilingualGlossaryModalProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return BILINGUAL_GLOSSARY;
    return BILINGUAL_GLOSSARY.filter(
      (g) =>
        g.termZh.toLowerCase().includes(q) ||
        g.termEn.toLowerCase().includes(q) ||
        g.symbol.toLowerCase().includes(q) ||
        g.signConvention.toLowerCase().includes(q) ||
        g.module.toLowerCase().includes(q),
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="双语物理符号与正负号惯例词典"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card modal-card--wide">
        <header className="modal-card__head">
          <div className="btn-group">
            <BookMarked size={16} aria-hidden="true" />
            <strong>双语术语 · 符号与正负号惯例速查词典</strong>
          </div>
          <button type="button" className="icon-btn icon-btn--xs" aria-label="关闭词典" onClick={onClose}>
            <X size={15} aria-hidden="true" />
          </button>
        </header>

        <div className="modal-card__body">
          <div className="search-field" style={{ marginBottom: '12px' }}>
            <Search size={14} className="search-field__icon" aria-hidden="true" />
            <input
              type="search"
              className="search-field__input"
              placeholder="搜中文/英文术语、符号或正负号惯例（如 莫尔圆 / signature / Killing / 剪力）"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="glossary-list">
            {filtered.map((item) => (
              <article key={item.termEn} className="glossary-item">
                <div className="glossary-item__top">
                  <div>
                    <strong className="glossary-item__zh">{item.termZh}</strong>
                    <span className="glossary-item__en">{item.termEn}</span>
                  </div>
                  <span className="badge badge--xs">{item.module}</span>
                </div>
                <div className="glossary-item__sym">
                  <RichInline text={item.symbol} />
                </div>
                <p className="glossary-item__note">
                  <strong>符号/惯例提醒：</strong>
                  <RichInline text={item.signConvention} />
                </p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
