import { putPerson } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function PUT(req: Request, ctx: { params: Promise<{ external_ref: string }> }) {
  const { external_ref } = await ctx.params;
  return putPerson(req, external_ref);
}
