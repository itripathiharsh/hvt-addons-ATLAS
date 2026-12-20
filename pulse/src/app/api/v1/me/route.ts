import { getMe } from "@/lib/api";
export const dynamic = "force-dynamic";
export const GET = (req: Request) => getMe(req);
