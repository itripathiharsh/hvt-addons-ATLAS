import type { ApplicantStatus, ReferralStatus, Source } from '@/lib/types';

export const SOURCE_LABEL: Record<Source, string> = {
  direct: 'Direct',
  referral: 'Referral',
  google_jobs: 'Google Jobs',
  linkedin: 'LinkedIn',
  campus: 'Campus',
  other: 'Other',
};

export function SourceBadge({ source, detail }: { source: Source; detail?: string | null }) {
  const cls = source === 'referral' ? 'badge-violet' : source === 'google_jobs' ? 'badge-blue' : source === 'linkedin' ? 'badge-blue' : source === 'campus' ? 'badge-amber' : '';
  return (
    <span className={`badge ${cls}`}>
      {SOURCE_LABEL[source]}
      {detail ? ` · ${detail}` : ''}
    </span>
  );
}

export const APPLICANT_STATUS_LABEL: Record<ApplicantStatus, string> = {
  received: 'New',
  in_review: 'In review',
  shortlisted: 'Shortlisted',
  rejected: 'Rejected',
  hired: 'Hired',
  withdrawn: 'Withdrawn',
};

export function ApplicantStatusBadge({ status }: { status: ApplicantStatus }) {
  const cls = {
    received: 'badge-violet',
    in_review: 'badge-blue',
    shortlisted: 'badge-amber',
    rejected: 'badge-red',
    hired: 'badge-green',
    withdrawn: '',
  }[status];
  return <span className={`badge badge-dot ${cls}`}>{APPLICANT_STATUS_LABEL[status]}</span>;
}

export const REFERRAL_STATUS_LABEL: Record<ReferralStatus, string> = {
  submitted: 'Submitted',
  in_process: 'In process',
  hired: 'Hired',
  bonus_pending: 'Bonus pending',
  bonus_paid: 'Bonus paid',
  not_selected: 'Not selected',
  expired: 'Expired',
};

export function ReferralStatusBadge({ status }: { status: ReferralStatus }) {
  const cls = {
    submitted: '',
    in_process: 'badge-blue',
    hired: 'badge-green',
    bonus_pending: 'badge-violet',
    bonus_paid: 'badge-green',
    not_selected: '',
    expired: '',
  }[status];
  return <span className={`badge badge-dot ${cls}`}>{REFERRAL_STATUS_LABEL[status]}</span>;
}

const ORDER: ReferralStatus[] = ['submitted', 'in_process', 'hired', 'bonus_pending', 'bonus_paid'];
const ORDER_LABEL = ['Referred', 'In process', 'Hired', 'Bonus pending', 'Paid'];

export function ReferralTimeline({ status, labels = false }: { status: ReferralStatus; labels?: boolean }) {
  const idx = ORDER.indexOf(status);
  const off = status === 'not_selected' || status === 'expired';
  return (
    <div aria-label={`Status: ${REFERRAL_STATUS_LABEL[status]}`}>
      <div className="timeline">
        {ORDER.map((s, i) => (
          <div key={s} className={off ? (i === 0 ? 'off' : '') : i <= idx ? (status === 'bonus_paid' ? 'paid' : 'on') : ''} />
        ))}
      </div>
      {labels && (
        <div className="timeline-labels">
          {ORDER_LABEL.map((l, i) => (
            <span key={l} className={!off && i <= idx ? 'on' : ''}>
              {l}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function PageHead({ title, sub, children }: { title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="page-head rise">
      <div style={{ minWidth: 0 }}>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="actions">{children}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, body, children }: { icon?: React.ReactNode; title: string; body?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="empty">
      {icon && <div className="empty-art">{icon}</div>}
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {children}
    </div>
  );
}
