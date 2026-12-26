import { cx } from '../lib/utils.js'

export function BrandMark({ size = 42, className = '' }) {
  return (
    <span
      className={cx('relative inline-flex flex-none items-center justify-center overflow-hidden rounded-[14px] bg-lime-glow shadow-[0_8px_20px_-8px_rgba(185,231,105,0.65)]', className)}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        <circle cx="24" cy="19" r="8.2" fill="#0c3a2a" />
        <path d="M19 17.3c2.8-3.2 7.2-3.2 10 0-2.8 3.2-7.2 3.2-10 0Z" fill="#b9e769" />
        <path d="M24 36c-6.4 0-10.8-3.3-12-8.6 6.2-.9 11 2.5 12 8.6Z" fill="#0c3a2a" />
        <path d="M24 36c6.4 0 10.8-3.3 12-8.6-6.2-.9-11 2.5-12 8.6Z" fill="#166b4a" />
        <path d="M24 29.5V38" stroke="#0c3a2a" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    </span>
  )
}

export function Brand({ dark = false, compact = false, markSize = 40 }) {
  return (
    <div className="flex items-center gap-3">
      <BrandMark size={markSize} />
      <div className="leading-none">
        <div className={cx('text-[19px] font-extrabold tracking-[0.02em]', dark ? 'text-ink' : 'text-white')}>
          HELIOT<span className="text-[#8fd66b]">.AI</span>
        </div>
        {!compact ? (
          <div className={cx('mt-1.5 text-[9.5px] font-bold uppercase tracking-[0.2em]', dark ? 'text-muted' : 'text-emerald-100/50')}>
            Smart Farming Solutions
          </div>
        ) : null}
      </div>
    </div>
  )
}
