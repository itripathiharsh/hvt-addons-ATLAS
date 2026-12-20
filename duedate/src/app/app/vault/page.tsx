import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/data/db';
import { formatDate, fyLabel } from '@/lib/dates';
import { CATEGORY_LABELS } from '@/lib/engine/starter-pack';
import { obligationViews } from '@/lib/services/repo';
import { signedFileUrl } from '@/lib/signed-url';
import { Icon } from '@/components/icons';
import { Empty, PageHead, StatusBadge } from '@/components/ui';

export default async function Vault({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const s = await requireSession();
  const q = ((await searchParams).q ?? '').trim().toLowerCase();
  const [fileRows, obs] = await Promise.all([db().list('obligation_files', { org_id: s.org.id }), obligationViews(s.org.id)]);
  const byOb = new Map(obs.map((o) => [o.id, o]));
  const items = fileRows.map((f) => ({ f, o: byOb.get(f.obligation_id)! })).filter((x) => x.o)
    .filter(({ f, o }) => !q || [o.reference_no, o.period_label, o.rule.form_name, o.title, f.file_name].some((v) => v?.toLowerCase().includes(q)))
    .sort((a, b) => (a.o.due_date < b.o.due_date ? 1 : -1));
  // entity → FY → category → period
  const groups = new Map<string, typeof items>();
  for (const it of items) {
    const fy = fyLabel(Number(it.o.period_start.slice(0, 4)) - (Number(it.o.period_start.slice(5, 7)) < 4 ? 1 : 0));
    const key = `${fy} · ${CATEGORY_LABELS[it.o.rule.category]}`;
    groups.set(key, [...(groups.get(key) ?? []), it]);
  }
  return (
    <>
      <PageHead
        eyebrow="Document vault"
        title="Every challan and acknowledgement"
        sub="Filed by entity, financial year, category and period. Private: download links expire after 10 minutes."
        actions={
          <form action="/app/vault" style={{ display: 'flex', gap: 8 }} role="search">
            <div style={{ position: 'relative' }}>
              <Icon name="search" size={14} className="faint" style={{ position: 'absolute', left: 10, top: 10 }} />
              <input className="input" name="q" defaultValue={q} placeholder="Reference, period or form" style={{ width: 260, paddingLeft: 30 }} aria-label="Search the vault" />
            </div>
            <button className="btn" type="submit">Search</button>
          </form>
        }
      />
      {groups.size === 0 && <div className="panel"><Empty icon="vault" title={q ? `No proof matches “${q}”` : 'No proof files yet'} action={q ? <Link href="/app/vault" className="btn btn-sm">Clear search</Link> : undefined}>Files appear here when items are marked filed.</Empty></div>}
      {[...groups.entries()].map(([k, list], gi) => (
        <section key={k} className="panel rise" style={{ marginBottom: 14, overflow: 'hidden', ['--i' as string]: gi }}>
          <div className="panel-head"><h2>{k}</h2><span className="chip num">{list.length}</span></div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>File</th><th>Obligation</th><th className="hide-sm">Reference</th><th className="right">Status</th></tr></thead>
              <tbody>
                {list.map(({ f, o }) => (
                  <tr key={f.id}>
                    <td>
                      <a href={signedFileUrl(f.id)} target="_blank" rel="noreferrer" className="who" style={{ maxWidth: 340 }}>
                        <span className={`file-ico ${f.mime === 'application/pdf' ? 'pdf' : ''}`}>{f.mime === 'application/pdf' ? 'PDF' : 'IMG'}</span>
                        <span style={{ minWidth: 0 }}><span className="t-title truncate" style={{ display: 'block' }}>{f.file_name}</span><span className="t-sub num">{(f.size / 1024).toFixed(0)} KB</span></span>
                      </a>
                    </td>
                    <td><Link href={`/app/obligations/${o.id}`} className="t-title">{o.title}</Link><div className="t-sub"><span className="mono">{o.period_label}</span> · due {formatDate(o.due_date)}</div></td>
                    <td className="hide-sm mono small secondary">{o.reference_no ?? '—'}</td>
                    <td className="right"><StatusBadge s={o.display} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <p className="faint small">Auditor ZIP export (every proof plus a CSV index for a financial year) is planned.</p>
    </>
  );
}
