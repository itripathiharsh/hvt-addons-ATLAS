import { postOnboarding } from "@/lib/api";
export const dynamic = "force-dynamic";
export const POST = (req: Request) => postOnboarding(req);
