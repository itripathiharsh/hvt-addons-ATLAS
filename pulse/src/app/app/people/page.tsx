import { requireSession } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { tenureBand } from "@/lib/anonymity";
import { formatDay, istDay } from "@/lib/util";
import { PageHead } from "@/components/ui";
import { importCsvAction } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "People" };

type SP = { created?: string; updated?: string; skipped?: string; dept?: string };

export default async function People({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { org } = await requireSession(["owner", "admin"]);
  const people = (await getStore().all("people", { orgId: org.id })).sort((a, b) => Number(b.active) - Number(a.active) || a.department.localeCompare(b.department) || a.name.localeCompare(b.name));
  const byId = new Map(people.map((p) => [p.id, p]));
  const depts = [...new Set(people.map((p) => p.department))].sort();
  const shown = sp.dept ? people.filter((p) => p.department === sp.dept) : people;
  const today = istDay();
  return (
    <>
      <PageHead title="People & groups" sub="The roster used to send links and work out coarse groups (department, location, tenure band). It is never joined to answers. Atlas keeps it in sync with PUT /api/v1/people.">
        <span className="badge">{people.filter((p) => p.active).length} active</span>
        <span className="badge">{people.filter((p) => !p.active).length} left</span>
      </PageHead>
      {sp.created !== undefined && (
        <div className="notice notice-good rise" style={{ marginBottom: 14 }}>Imported: {sp.created} new, {sp.updated} updated{Number(sp.skipped) ? `, ${sp.skipped} skipped (missing name or a valid email)` : ""}.</div>
      )}
      <div className="grid side-grid">
        <div className="stack">
          <div className="row wrap">
            <a className="chip" aria-pressed={!sp.dept} href="/app/people">All</a>
            {depts.map((d) => (<a key={d} className="chip" aria-pressed={sp.dept === d} href={`/app/people?dept=${encodeURIComponent(d)}`}>{d} · {people.filter((p) => p.department === d && p.active).length}</a>))}
          </div>
          <div className="table-wrap rise">
            <table className="table">
              <thead><tr><th>Name</th><th>Department</th><th>Location</th><th>Manager</th><th>Joined</th><th>Tenure</th><th>Atlas ref</th></tr></thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id} style={{ opacity: p.active ? 1 : 0.55 }}>
                    <td><div style={{ fontWeight: 550 }}>{p.name}</div><div className="muted" style={{ fontSize: 12 }}>{p.email}</div></td>
                    <td>{p.department}</td>
                    <td>{p.location}</td>
                    <td className="muted">{p.managerPersonId ? byId.get(p.managerPersonId)?.name : "—"}</td>
                    <td className="muted">{formatDay(p.joinedOn)}</td>
                    <td><span className="badge">{p.active ? tenureBand(p.joinedOn, today) : `left ${formatDay(p.lastWorkingDate)}`}</span></td>
                    <td className="mono muted">{p.externalRef ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <form action={importCsvAction} className="card stack rise">
          <h3>Import a CSV</h3>
          <p className="muted" style={{ fontSize: 12.5 }}>Columns: <span className="mono">email,name,department,location,manager_email,joined_on,external_ref</span>. Existing people are matched by email and updated.</p>
          <input className="input" type="file" name="file" accept=".csv,text/csv" style={{ paddingTop: 6 }} />
          <div className="field">
            <label className="label" htmlFor="csv">…or paste rows</label>
            <textarea className="textarea mono" id="csv" name="csv" style={{ minHeight: 120, fontSize: 12 }} placeholder={"email,name,department,location,manager_email,joined_on\nasha.verma@neemtree.example,Asha Verma,Sales,Gurugram,karan.malhotra@neemtree.example,2026-12-01"} />
          </div>
          <button className="btn btn-primary">Import</button>
        </form>
      </div>
    </>
  );
}
