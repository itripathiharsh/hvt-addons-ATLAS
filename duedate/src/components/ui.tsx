import { STATUS_META, type DisplayStatus } from '@/lib/status';
import { Icon } from './icons';
import { formatDate, parseDate, monthShort, type ISODate } from '@/lib/dates';

const TONE: Record<string, string> = {
  neutral: '', warn: 't-warn', info: 't-info', danger: 't-danger', teal: 't-filed', late: 't-late', ok: 't-ok', muted: 't-muted',
};

export function StatusBadge({ s }: { s: DisplayStatus }) {
  const m = STATUS_META[s];
  return <span className={`pill ${TONE[m.tone] ?? ''}`} data-status={s}><span className="dot" />{m.label}</span>;
}

/** Every rule stays "To verify" until a person checks it against the official source. */
export function VerifyBadge({ verifiedOn }: { verifiedOn: string | null }) {
  if (verifiedOn) return <span className="pill t-ok" title="Checked against the official source"><span className="dot" />Checked {formatDate(verifiedOn)}</span>;
  return <span className="pill t-verify" title="Not yet checked against the official source"><span className="dot" />To verify</span>;
}

export function VerifyNote({ sourceUrl, verifiedOn }: { sourceUrl: string; verifiedOn: string | null }) {
  return (
    <div className={`note ${verifiedOn ? '' : 'warn'}`}>
      <Icon name="info" size={15} />
      <div>
        {verifiedOn
          ? <>Based on official sources, last checked on {formatDate(verifiedOn)}. Verify before filing.</>
          : <><b>To verify — check the official source.</b> Nobody has checked this rule against the source yet, so confirm the date and form before you file.</>}
        {' '}<a className="link" href={sourceUrl} target="_blank" rel="noreferrer">Open source</a>
      </div>
    </div>
  );
}

/** Serif day numeral with a small-caps month: the ledger's date column. */
export function DateNum({ date, overdue }: { date: ISODate; overdue?: boolean }) {
  const { d, m, y } = parseDate(date);
  return <span className={`dnum ${overdue ? 'overdue' : ''}`} title={formatDate(date)}><b>{d}</b><span>{monthShort(m)} {String(y).slice(2)}</span></span>;
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
}

export function Avatar({ name, small, large }: { name: string; small?: boolean; large?: boolean }) {
  return <span className={`avatar ${small ? 'sm' : ''} ${large ? 'lg' : ''}`} title={name} aria-hidden>{initials(name)}</span>;
}

export function Person({ name, sub }: { name: string | null | undefined; sub?: string }) {
  if (!name) return <span className="faint">Unassigned</span>;
  return (
    <span className="who">
      <Avatar name={name} small />
      <span className="truncate">{name}{sub && <span className="muted"> · {sub}</span>}</span>
    </span>
  );
}

/** A single thin arc in the accent colour. */
export function ScoreRing({ value, size = 112 }: { value: number | null; size?: number }) {
  const r = 46, c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value ?? 0));
  const len = (v / 100) * c;
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={value === null ? 'No score yet' : `${v}% on time`}>
      <svg viewBox="0 0 104 104" aria-hidden>
        <circle className="track" cx="52" cy="52" r={r} fill="none" strokeWidth="6" />
        {value !== null && (
          <circle className="bar" cx="52" cy="52" r={r} fill="none" strokeWidth="6"
            strokeDasharray={`${len} ${c}`} style={{ ['--len' as string]: `${len}` }} />
        )}
      </svg>
      <div className="val"><b>{value === null ? '—' : v}{value !== null && <small>%</small>}</b></div>
    </div>
  );
}

export function Empty({ title, children, action, icon = 'calendar', center }: { title: string; children?: React.ReactNode; action?: React.ReactNode; icon?: Parameters<typeof Icon>[0]['name']; center?: boolean }) {
  return (
    <div className={`empty ${center ? 'center' : ''}`}>
      <span className="empty-art"><Icon name={icon} size={18} /></span>
      <b>{title}</b>
      {children && <span>{children}</span>}
      {action}
    </div>
  );
}

export function PageHead({ eyebrow, title, sub, actions }: { eyebrow?: React.ReactNode; title: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="page-head">
      <div style={{ minWidth: 0 }}>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="page-title">{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}
