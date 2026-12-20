import type { Blocker, DB } from "@/lib/types";
import type { Viewer } from "@/lib/server/session";
import { blockerAgeDays } from "@/lib/domain/blockers";
import { DEFAULT_TZ, formatDay, localParts } from "@/lib/time";
import { acknowledgeBlockerAction, resolveBlockerAction } from "@/app/actions";
import { Avatar, Icon, SeverityPill, StatusPill } from "./ui";

export function projectName(db: DB, ref: string | null) {
  if (!ref) return null;
  return db.person_tasks.find((t) => t.project_ref === ref)?.project_name ?? ref;
}

/** One blocker as a list row. Actions show for the lead, the person blocked and the unblocker. */
export function BlockerCard({ b, v, today, compact = false }: { b: Blocker; v: Viewer; today: string; compact?: boolean }) {
  const name = (id: string | null) => v.db.people.find((p) => p.id === id)?.name ?? "—";
  // A resolved blocker stops ageing on the day it was resolved.
  const age = blockerAgeDays(b, b.status === "resolved" && b.resolved_at ? localParts(new Date(b.resolved_at), DEFAULT_TZ).day : today);
  const canAct = !v.readOnly && b.status !== "resolved" && (v.canManageTeam(b.team_id) || b.raised_by === v.person.id || b.unblocker_id === v.person.id);
  const cls = b.status === "resolved" ? "done" : b.status === "acknowledged" ? "ack" : b.severity === "slow" ? "slow" : "";
  const project = projectName(v.db, b.project_ref);
  return (
    <div className={`li blk ${cls}`}>
      <Avatar name={name(b.raised_by)} />
      <div className="li-main">
        <div className="li-title">
          <span>{name(b.raised_by)}</span>
          <StatusPill status={b.status} />
          {b.status !== "resolved" && <SeverityPill severity={b.severity} />}
          {project && <span className="chip"><b>PRJ</b><span>{project}</span></span>}
        </div>
        <div className="blk-text">{b.text}</div>
        <div className="li-meta">
          <span className="row" style={{ gap: 5 }}><Icon name="clock" size={12} /><span className="mono">{b.status === "resolved" ? `open ${age === 0 ? "under a day" : `${age}d`} · since ${formatDay(b.opened_on)}` : age === 0 ? "raised today" : `${age}d open · since ${formatDay(b.opened_on)}`}</span></span>
          {b.carried_days > 0 && b.status !== "resolved" && <span>Carried over {b.carried_days}×</span>}
          {b.unblocker_id && <span>Unblocker <strong>{name(b.unblocker_id)}</strong></span>}
          {b.status === "resolved" && b.resolved_at && <span>Resolved {formatDay(b.resolved_at.slice(0, 10))}{b.resolved_by ? <> by <strong>{name(b.resolved_by)}</strong></> : null}{b.resolution_note ? ` · “${b.resolution_note}”` : ""}</span>}
        </div>
        {canAct && !compact && (
          <div className="blk-actions">
            {b.status === "open" && (
              <form action={acknowledgeBlockerAction}>
                <input type="hidden" name="id" value={b.id} />
                <button className="btn btn-sm">Acknowledge</button>
              </form>
            )}
            <form action={resolveBlockerAction} className="grow">
              <input type="hidden" name="id" value={b.id} />
              <input name="note" className="input input-sm" placeholder="How was it resolved? (optional)" aria-label="Resolution note" maxLength={300} />
              <button className="btn btn-sm"><Icon name="check" size={13} />Resolve</button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
