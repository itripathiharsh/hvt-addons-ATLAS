import Link from "next/link";
import type { CSSProperties } from "react";
import { requireSession } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { appLinksFor } from "@/lib/surveys";
import { THEME_LABEL } from "@/lib/library";
import { effectiveThreshold } from "@/lib/anonymity";
import { formatDay } from "@/lib/util";
import { AnonymityPromise, EmptyState, PageHead } from "@/components/ui";
import { IconArrowRight, IconMegaphone } from "@/components/icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "You said, we did" };

export default async function Feed() {
  const { org, member } = await requireSession();
  const store = getStore();
  const items = (await store.all("actions", { orgId: org.id })).filter((a) => a.published).sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  // The in-app card, as Atlas "My Work" would show it: a fresh single-use link for each open survey.
  const links = member.personId ? await appLinksFor(org.id, member.personId) : [];
  return (
    <>
      <PageHead title="You said, we did" sub={`What ${org.name} changed because of what people said in Pulse.`} />
      {links.length > 0 && (
        <div className="card rise" style={{ marginBottom: 18, borderColor: "var(--line)" }}>
          <div className="row between wrap" style={{ gap: 14 }}>
            <div>
              <div className="eyebrow" style={{ color: "var(--rose-700)" }}>{links.length} quick survey{links.length > 1 ? "s" : ""} · about 60 seconds</div>
              <h3 style={{ fontSize: 18, marginTop: 4 }}>{links[0].survey.title}</h3>
              <p className="muted" style={{ marginTop: 2 }}>Closes {formatDay(links[0].survey.closesAt)}.</p>
            </div>
            <Link href={`/a/${links[0].token}`} className="btn btn-primary btn-lg">Answer now <IconArrowRight /></Link>
          </div>
          <div style={{ marginTop: 14 }}><AnonymityPromise threshold={effectiveThreshold(org)} /></div>
        </div>
      )}
      <div className="stack" style={{ maxWidth: 760 }}>
        {items.length === 0 && <EmptyState icon={<IconMegaphone />} title="Nothing published yet">When HR acts on what people said, the update appears here for everyone.</EmptyState>}
        {items.map((a, i) => (
          <article key={a.id} className="card rise" style={{ ["--i" as string]: i } as CSSProperties}>
            <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
              <span className={a.status === "done" ? "badge badge-good" : "badge badge-warn"}>{a.status === "done" ? "Done" : "In progress"}</span>
              {a.theme && <span className="badge">{THEME_LABEL[a.theme]}</span>}
              <span className="badge">{a.groupType === "company" ? "Everyone" : a.groupValue}</span>
              <span className="muted" style={{ fontSize: 12 }}>{formatDay(a.publishedAt?.slice(0, 10))}</span>
            </div>
            <h3 style={{ fontSize: 17 }}>{a.title}</h3>
            <p className="secondary" style={{ marginTop: 8, lineHeight: 1.6 }}>{a.body}</p>
            <div className="muted" style={{ fontSize: 12.5, marginTop: 10 }}>Owner: {a.ownerName}</div>
          </article>
        ))}
      </div>
    </>
  );
}
