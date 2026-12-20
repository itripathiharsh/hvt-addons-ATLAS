import { getOpenSurveys } from "@/lib/api";
export const dynamic = "force-dynamic";
export const GET = (req: Request) => getOpenSurveys(req);
