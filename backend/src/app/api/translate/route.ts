import { z } from "zod";
import { CONTENT_ROLES, requireRole } from "@/lib/auth";
import { HttpError, body, handle, ok } from "@/lib/http";
import { LANGS, translate, translationProvider } from "@/lib/translate";
import { limitOrThrow, rlKey } from "@/lib/security";

const Input = z.object({
  items: z
    .array(z.object({ key: z.string().max(100), lang: z.enum(LANGS), text: z.string().min(1).max(8000) }))
    .min(1)
    .max(40),
  targets: z.array(z.enum(LANGS)).optional(),
});

/** Is automatic translation configured? (the dashboard hides the buttons otherwise) */
export const GET = handle(async (req: Request) => {
  await requireRole(req, CONTENT_ROLES);
  return ok({ available: !!translationProvider(), provider: translationProvider() });
});

/** Staff only: translate dashboard texts into the other app languages. */
export const POST = handle(async (req: Request) => {
  const user = await requireRole(req, CONTENT_ROLES);
  if (!translationProvider()) throw new HttpError(503, "Automatic translation is not configured (ANTHROPIC_API_KEY or DEEPL_API_KEY)");
  const { items, targets } = Input.parse(await body(req));
  // Paid API: a budget per employee and for the whole ministry, so a script or stolen session cannot run up the bill
  limitOrThrow(rlKey("translate", user.id), Number(process.env.TRANSLATE_PER_USER_HOURLY ?? 100), 60 * 60_000);
  limitOrThrow("translate-all", Number(process.env.TRANSLATE_DAILY_BUDGET ?? 2000), 24 * 3_600_000);
  try {
    return ok({ translations: await translate(items, targets) });
  } catch (e) {
    throw new HttpError(502, (e as Error).message);
  }
});
