// The last recorded run, for when live checks are off or used up.
import { savedRun } from "../../server.ts";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export const GET = () => savedRun();
