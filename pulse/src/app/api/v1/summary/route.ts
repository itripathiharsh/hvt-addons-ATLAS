import { getSummary } from "@/lib/api";
export const dynamic = "force-dynamic";
export const GET = (req: Request) => getSummary(req);
