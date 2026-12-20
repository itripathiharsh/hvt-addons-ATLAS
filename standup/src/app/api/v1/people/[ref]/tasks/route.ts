import { ApiError, apiWrite } from "@/lib/server/api";

/** Atlas pushes a person's open tasks (nightly + on change). Replaces the list. Body: { tasks: [{ ref, title, project_ref?, project_name? }] } */
export async function PUT(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const { ref } = await ctx.params;
  return apiWrite(req, ({ db, orgId, now }, body) => {
    const p = db.people.find((x) => x.org_id === orgId && x.external_ref === ref);
    if (!p) throw new ApiError(404, `No person with external_ref ${ref}. PUT /api/v1/people/${ref} first.`);
    if (!Array.isArray(body.tasks)) throw new ApiError(422, "tasks must be an array");
    if (body.tasks.length > 200) throw new ApiError(422, "At most 200 open tasks per person");
    const tasks = body.tasks.map((t: unknown, i: number) => {
      const o = t as Record<string, unknown>;
      if (typeof o?.ref !== "string" || typeof o?.title !== "string" || !o.ref || !o.title) throw new ApiError(422, `tasks[${i}] needs ref and title`);
      return {
        person_id: p.id,
        task_ref: o.ref.slice(0, 80),
        title: o.title.slice(0, 200),
        project_ref: typeof o.project_ref === "string" ? o.project_ref.slice(0, 80) : null,
        project_name: typeof o.project_name === "string" ? o.project_name.slice(0, 120) : null,
        updated_at: now.toISOString(),
      };
    });
    db.person_tasks = db.person_tasks.filter((t) => t.person_id !== p.id).concat(tasks);
    return { person_ref: ref, tasks: tasks.length };
  });
}
