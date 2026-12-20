"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { runSchedulerNow } from "@/app/actions";
import type { TickReport } from "@/lib/domain/scheduler";
import { Icon } from "./ui";

export function SchedulerButton() {
  const [pending, start] = useTransition();
  const [report, setReport] = useState<TickReport | null>(null);
  const router = useRouter();
  const nothing = report && report.prompted.length + report.skipped.length + report.summaries.length === 0;
  return (
    <div className="stack-sm">
      <button
        className="btn btn-primary btn-block"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setReport(await runSchedulerNow());
            router.refresh();
          })
        }
      >
        <Icon name="play" size={13} />{pending ? "Running…" : "Run the scheduler now"}
      </button>
      {report && (
        <div className={`alert ${nothing ? "alert-quiet" : "alert-amber"} t-sm enter`} role="status">
          <strong className="num">{report.prompted.length} prompt{report.prompted.length === 1 ? "" : "s"}</strong> · {report.skipped.length} skipped · {report.summaries.length} digest{report.summaries.length === 1 ? "" : "s"}
          {report.prompted.length > 0 && <div className="t-xs" style={{ marginTop: 4 }}>{report.prompted.map((p) => `${p.person.split(" ")[0]} ${p.local}`).join(" · ")}</div>}
          {report.skipped.length > 0 && <div className="t-xs" style={{ marginTop: 4 }}>{report.skipped.map((s) => `${s.person.split(" ")[0]}: ${s.reason}`).join(" · ")}</div>}
          {nothing && <div className="t-xs" style={{ marginTop: 4 }}>Nothing due. Anyone already prompted today won&apos;t get a second email. Try 09:35 or 11:05.</div>}
        </div>
      )}
    </div>
  );
}
