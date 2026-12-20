import Link from 'next/link';
import { can, requireSession } from '@/lib/auth';
import { db } from '@/lib/data/db';
import { formatDate } from '@/lib/dates';
import { ENTITY_TYPE_LABELS, STATE_NAMES } from '@/lib/engine/rules';
import { NO_PT_STATES } from '@/lib/engine/starter-pack';
import { latestHeadcount } from '@/lib/services/facts';
import { ActionForm, Submit } from '@/components/action-form';
import { Icon } from '@/components/icons';
import { PageHead } from '@/components/ui';
import { saveSetup } from '../actions';

const STATES = ['KA', 'MH', 'TN', 'TS', 'WB', 'GJ', 'AP', 'KL', 'MP', 'DL', 'UP', 'HR'];

function YesNo({ name, value }: { name: string; value: boolean }) {
  return (
    <div className="yn">
      <label><input type="radio" name={name} value="yes" defaultChecked={value} />Yes</label>
      <label><input type="radio" name={name} value="no" defaultChecked={!value} />No</label>
    </div>
  );
}

export default async function Setup({ searchParams }: { searchParams: Promise<{ onboarding?: string }> }) {
  const s = await requireSession();
  const onboarding = (await searchParams).onboarding === '1';
  const store = db();
  const [entity] = await store.list('entities', { org_id: s.org.id });
  const [ef] = entity ? await store.list('entity_facts', { org_id: s.org.id, entity_id: entity.id }) : [];
  const snaps = entity ? latestHeadcount(await store.list('headcount_snapshots', { org_id: s.org.id, entity_id: entity.id }), entity.id) : [];
  const locs = entity ? await store.list('locations', { org_id: s.org.id, entity_id: entity.id }) : [];
  const hc = (st: string) => snaps.find((x) => x.state_code === st);
  const editable = can(s.role, 'settings');
  let q = 0;
  const Q = ({ title, help, children }: { title: string; help?: string; children: React.ReactNode }) => (
    <div className="q">
      <span className="q-num">{String(++q).padStart(2, '0')}</span>
      <div style={{ minWidth: 0 }}><div className="q-title">{title}</div>{help ? <div className="q-help">{help}</div> : <div style={{ height: 10 }} />}{children}</div>
    </div>
  );
  return (
    <>
      <PageHead
        eyebrow={onboarding ? 'Step 1 of 2 · Onboarding' : 'Company setup · applicability wizard'}
        title={`Which filings apply to ${s.org.name}?`}
        sub={<>Nine questions. The answers decide what applies, and you can override any rule afterwards.{snaps[0] && <> Headcount last updated {formatDate(snaps[0].as_of)}, {snaps[0].source === 'atlas' ? 'synced from Atlas' : 'entered by hand'}.</>}</>}
        actions={!onboarding ? <Link href="/app/setup/result" className="btn">See what applies <span className="arrow">→</span></Link> : undefined}
      />
      {!editable && <div className="note" style={{ marginBottom: 16 }}><Icon name="lock" size={15} /><span>Only owners and admins can change company setup. You’re viewing it read-only.</span></div>}
      <ActionForm action={saveSetup} className="panel rise" style={{ overflow: 'hidden' }}>
        {onboarding && <input type="hidden" name="onboarding" value="1" />}
        <fieldset disabled={!editable} style={{ border: 0, margin: 0, padding: 0 }}>
          <Q title="The legal entity" help="As registered. You can add more entities later.">
            <div className="grid grid-3" style={{ gap: 10 }}>
              <label className="field span-2"><span>Legal name</span><input className="input" name="legal_name" defaultValue={entity?.legal_name ?? s.org.name} required /></label>
              <label className="field"><span>Type</span>
                <select className="select" name="type" defaultValue={entity?.type ?? 'pvt_ltd'}>{Object.entries(ENTITY_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v[0].toUpperCase() + v.slice(1)}</option>)}</select></label>
              <label className="field"><span>PAN</span><input className="input mono" name="pan" defaultValue={entity?.pan ?? ''} maxLength={10} /></label>
              <label className="field"><span>TAN <span className="hint">needed for TDS</span></span><input className="input mono" name="tan" defaultValue={entity?.tan ?? ''} maxLength={10} /></label>
              <label className="field"><span>CIN <span className="hint">optional</span></span><input className="input mono" name="cin" defaultValue={entity?.cin ?? ''} /></label>
              <label className="field"><span>PF establishment code</span><input className="input mono" name="pf_code" defaultValue={entity?.pf_code ?? ''} /></label>
              <label className="field"><span>ESI code</span><input className="input mono" name="esi_code" defaultValue={entity?.esi_code ?? ''} /></label>
              <label className="field"><span>GSTIN(s) <span className="hint">comma-separated</span></span><input className="input mono" name="gstin" defaultValue={entity?.gstin.join(', ') ?? ''} /></label>
            </div>
          </Q>
          <Q title="Where are your staff, and how many earn ≤ ₹21,000/month?" help="Staff per state decides professional tax, labour welfare fund and Shops & Establishment. The low-wage count decides ESI (ceiling to verify).">
            <div className="state-grid">
              {STATES.map((st) => (
                <div key={st} className="state-box">
                  <div className="nm"><span>{STATE_NAMES[st]}</span><span className="faint mono tiny">{st}</span></div>
                  <div className="two">
                    <input className="input input-sm" type="number" min={0} name={`hc_${st}`} defaultValue={hc(st)?.total ?? ''} placeholder="Staff" aria-label={`Staff in ${STATE_NAMES[st]}`} />
                    <input className="input input-sm" type="number" min={0} name={`esi_${st}`} defaultValue={hc(st)?.esi_eligible ?? ''} placeholder="≤ ₹21k" aria-label={`ESI-eligible staff in ${STATE_NAMES[st]}`} title="Staff earning ₹21,000/month or less" />
                  </div>
                  <input className="input input-sm" name={`city_${st}`} defaultValue={locs.find((l) => l.state_code === st)?.city ?? ''} placeholder="City" aria-label={`Office city in ${STATE_NAMES[st]}`} />
                  {NO_PT_STATES[st] && <span className="tiny faint">No professional tax in {NO_PT_STATES[st]}</span>}
                </div>
              ))}
            </div>
          </Q>
          <Q title="Registered office state">
            <select className="select" name="registered_state" style={{ maxWidth: 260 }} defaultValue={locs.find((l) => l.is_registered_office)?.state_code ?? ''}>
              <option value="">Same as the state with most staff</option>
              {STATES.map((st) => <option key={st} value={st}>{STATE_NAMES[st]}</option>)}
            </select>
          </Q>
          <Q title="Do you deduct TDS on salaries?" help="Drives the TDS deposit, 24Q returns and Form 16."><YesNo name="deducts_tds_salary" value={ef?.deducts_tds_salary ?? true} /></Q>
          <Q title="Do you deduct TDS on other payments (rent, contractors, professional fees)?" help="Drives 26Q."><YesNo name="deducts_tds_non_salary" value={ef?.deducts_tds_non_salary ?? true} /></Q>
          <Q title="Do you expect an income-tax liability this year?" help="Drives advance-tax instalments."><YesNo name="expects_tax_liability" value={ef?.expects_tax_liability ?? false} /></Q>
          <Q title="Are you registered with EPFO (even voluntarily, under 20 staff)?"><YesNo name="pf_registered" value={ef?.pf_registered ?? false} /></Q>
          <Q title="Are you covered by the Payment of Bonus Act?" help="Bonus return timing is event-based; we track it without a fixed date."><YesNo name="bonus_act_covered" value={ef?.bonus_act_covered ?? false} /></Q>
          <Q title="Are you GST-registered?" help="The GST pack comes later; we record it now."><YesNo name="gst_registered" value={ef?.gst_registered ?? false} /></Q>
          <div className="panel-foot">
            <span className="muted small">Saving re-runs applicability and generates this financial year’s obligations. Nothing is deleted.</span>
            <Submit>{onboarding ? 'Show what applies' : 'Save and re-run'} <span className="arrow">→</span></Submit>
          </div>
        </fieldset>
      </ActionForm>
    </>
  );
}
