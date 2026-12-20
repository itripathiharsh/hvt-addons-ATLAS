import Link from 'next/link';
import { can, requireSession } from '@/lib/auth';
import { db } from '@/lib/data/db';
import { CATEGORY_LABELS } from '@/lib/engine/starter-pack';
import { applicabilityFor } from '@/lib/services/org';
import { ActionForm, Submit } from '@/components/action-form';
import { Icon } from '@/components/icons';
import { Empty, VerifyBadge } from '@/components/ui';
import { CountUp } from '@/components/motion';
import { toggleRule } from '../../actions';

export default async function Result({ searchParams }: { searchParams: Promise<{ onboarding?: string }> }) {
  const s = await requireSession();
  const onboarding = (await searchParams).onboarding === '1';
  const [entity] = await db().list('entities', { org_id: s.org.id });
  if (!entity) return <div className="panel"><Empty icon="building" title="No entity yet" action={<Link href="/app/setup?onboarding=1" className="btn btn-primary">Start setup</Link>}>Answer the setup questions first.</Empty></div>;
  const rows = (await applicabilityFor(s.org.id, entity)).sort((a, b) => Number(b.enabled) - Number(a.enabled) || a.rule.title.localeCompare(b.rule.title));
  const on = rows.filter((r) => r.enabled);
  const editable = can(s.role, 'rules_toggle');
  return (
    <>
      <div className="page-head">
        <div style={{ minWidth: 0 }}>
          <div className="eyebrow">{onboarding ? 'Step 2 of 2 · Onboarding' : 'Applicability'}</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, flexWrap: 'wrap' }}>
            <span className="count-hero" data-testid="applies-count"><CountUp to={on.length} /></span>
            <h1 className="page-title">{on.length === 1 ? 'obligation applies' : 'obligations apply'} to {entity.legal_name}</h1>
          </div>
          <p className="page-sub">Each with the reason. Switch any rule on or off with a reason, for example “exempted establishment”.</p>
        </div>
        <div className="page-actions">
          <Link href="/app/setup" className="btn">Edit answers</Link>
          <Link href={onboarding ? '/app/settings/team' : '/app/calendar'} className="btn btn-primary">{onboarding ? 'Next: invite your team' : 'Open calendar'} <span className="arrow">→</span></Link>
        </div>
      </div>
      <div className="panel" style={{ overflow: 'hidden' }}>
        {rows.map((r, i) => (
          <div key={r.rule.key} className="app-row rise" style={{ ['--i' as string]: Math.min(i, 12) }}>
            <span className={`tick ${r.enabled ? '' : 'no'}`}><Icon name={r.enabled ? 'check' : 'x'} size={13} /></span>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <b style={{ fontSize: 13.5, fontWeight: 600 }}>{r.rule.title}</b>
                <span className="chip">{CATEGORY_LABELS[r.rule.category]}</span>
                {r.rule.frequency === 'event' && <span className="chip">Event-based · no fixed date</span>}
                <VerifyBadge verifiedOn={r.rule.verified_on} />
                {r.override_reason && <span className="pill t-info plain">Override: {r.override_reason}</span>}
              </div>
              <div className="why">{r.reason}</div>
            </div>
            {editable ? (
              <ActionForm action={toggleRule} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <input type="hidden" name="rule_key" value={r.rule.key} />
                <input className="input input-sm" name="reason" placeholder="Reason for override" defaultValue={r.override_reason ?? ''} style={{ width: 170 }} aria-label={`Override reason for ${r.rule.title}`} />
                <select className="select select-sm" name="mode" defaultValue={r.override_reason ? (r.enabled ? 'on' : 'off') : 'auto'} style={{ width: 110 }} aria-label={`Mode for ${r.rule.title}`}>
                  <option value="auto">Auto</option><option value="on">Force on</option><option value="off">Switch off</option>
                </select>
                <Submit className="btn btn-sm">Set</Submit>
              </ActionForm>
            ) : null}
          </div>
        ))}
      </div>
    </>
  );
}
