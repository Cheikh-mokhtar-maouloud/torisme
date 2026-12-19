/**
 * Automatic translation between Arabic, French and English for the dashboard.
 *
 * Provider is chosen by environment variables:
 *   - ANTHROPIC_API_KEY → Claude (default; handles tourism vocabulary, place names and Hassaniya terms well)
 *   - DEEPL_API_KEY     → DeepL (used when TRANSLATE_PROVIDER=deepl)
 * With neither key set, translation is unavailable and the dashboard says so.
 */
export type Lang = "ar" | "fr" | "en";
export const LANGS: Lang[] = ["ar", "fr", "en"];
export type Item = { key: string; lang: Lang; text: string };
export type Result = Record<string, Partial<Record<Lang, string>>>;

const NAMES: Record<Lang, string> = { ar: "Arabic", fr: "French", en: "English" };

export type Provider = "anthropic" | "deepl" | "mymemory";

/**
 * Which service translates:
 *  - ANTHROPIC_API_KEY set → Claude (best for place names and local terms)
 *  - DEEPL_API_KEY set     → DeepL
 *  - nothing set           → MyMemory, free and without a key (daily character quota; set
 *                            MYMEMORY_EMAIL to raise it). TRANSLATE_PROVIDER=none turns translation off.
 */
export function translationProvider(): Provider | null {
  const forced = process.env.TRANSLATE_PROVIDER;
  if (forced === "none") return null;
  if (forced === "deepl" && process.env.DEEPL_API_KEY) return "deepl";
  if (forced === "mymemory") return "mymemory";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.DEEPL_API_KEY) return "deepl";
  return "mymemory";
}

export async function translate(items: Item[], targets: Lang[] = LANGS): Promise<Result> {
  const provider = translationProvider();
  if (!provider) throw new Error("No translation provider configured");
  if (provider === "deepl") return viaDeepL(items, targets);
  if (provider === "mymemory") return viaMyMemory(items, targets);
  return viaClaude(items, targets);
}

const SYSTEM = `You translate content for the official tourism app of the Ministry of Tourism of Mauritania.
Translate each item into the requested languages. Rules:
- Keep the meaning, tone and level of detail; write natural, polished text, not word-for-word.
- Use the established spelling of Mauritanian place names in each language (e.g. شنقيط / Chinguetti, وادان / Ouadane, حوض آرغين / Banc d'Arguin, قلب الريشات / Structure de Richat / Richat Structure, أطار / Atar).
- Keep local terms that tourists meet on site, with a short gloss the first time if needed (e.g. الكيطنة → « la guetna » / "the guetna (date harvest)").
- Keep numbers, prices, units and currency codes (MRU) unchanged. Use Arabic punctuation (، ؛ ؟) in Arabic.
- Reply with JSON only: {"<key>": {"<lang>": "<translation>"}} for every item and every requested language except the item's own.`;

async function viaClaude(items: Item[], targets: Lang[]): Promise<Result> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.TRANSLATE_MODEL ?? "claude-haiku-5-5",
      max_tokens: 8000,
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: JSON.stringify({
            targets: targets.map((l) => NAMES[l] + ` (${l})`),
            items: items.map((i) => ({ key: i.key, from: NAMES[i.lang], text: i.text })),
          }),
        },
      ],
    }),
  });
  if (!r.ok) throw new Error(`Translation service error ${r.status}`);
  const data = (await r.json()) as { content: { type: string; text?: string }[] };
  const text = data.content.find((c) => c.type === "text")?.text ?? "{}";
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  const out = JSON.parse(json) as Result;
  // Keep only requested target languages, never overwrite the source
  const clean: Result = {};
  for (const i of items) {
    clean[i.key] = {};
    for (const l of targets) if (l !== i.lang && typeof out[i.key]?.[l] === "string") clean[i.key][l] = out[i.key][l];
  }
  return clean;
}

const DEEPL_CODE: Record<Lang, string> = { ar: "AR", fr: "FR", en: "EN-GB" };

async function viaDeepL(items: Item[], targets: Lang[]): Promise<Result> {
  const key = process.env.DEEPL_API_KEY!;
  const host = key.endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com";
  const out: Result = Object.fromEntries(items.map((i) => [i.key, {}]));
  // DeepL translates one source language at a time: group by source and target
  for (const src of LANGS) {
    const group = items.filter((i) => i.lang === src);
    if (!group.length) continue;
    for (const tgt of targets.filter((t) => t !== src)) {
      const r = await fetch(`${host}/v2/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `DeepL-Auth-Key ${key}` },
        body: JSON.stringify({ text: group.map((g) => g.text), source_lang: DEEPL_CODE[src].slice(0, 2), target_lang: DEEPL_CODE[tgt] }),
      });
      if (!r.ok) throw new Error(`Translation service error ${r.status}`);
      const data = (await r.json()) as { translations: { text: string }[] };
      group.forEach((g, n) => (out[g.key][tgt] = data.translations[n]?.text));
    }
  }
  return out;
}

/* ---------- MyMemory (free, no key) ---------- */

/** MyMemory takes short segments: split long text on sentence ends, keeping pieces under ~450 characters. */
function chunks(text: string, max = 450) {
  const parts = text.match(/[^.!?؟\n]+[.!?؟\n]*/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const p of parts) {
    if ((cur + p).length > max && cur) {
      out.push(cur);
      cur = "";
    }
    if (p.length > max) for (let i = 0; i < p.length; i += max) out.push(p.slice(i, i + max));
    else cur += p;
  }
  if (cur) out.push(cur);
  return out;
}

async function myMemoryOne(text: string, from: Lang, to: Lang) {
  const pieces = [];
  for (const part of chunks(text)) {
    const url = new URL("https://api.mymemory.translated.net/get");
    url.searchParams.set("q", part);
    url.searchParams.set("langpair", `${from}|${to}`);
    if (process.env.MYMEMORY_EMAIL) url.searchParams.set("de", process.env.MYMEMORY_EMAIL);
    const r = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`Translation service error ${r.status}`);
    const data = (await r.json()) as { responseStatus?: number | string; responseData?: { translatedText?: string }; responseDetails?: string };
    if (Number(data.responseStatus) !== 200 || !data.responseData?.translatedText) {
      throw new Error(/QUOTA|LIMIT/i.test(data.responseDetails ?? "") ? "Free daily translation quota reached" : "Translation failed");
    }
    pieces.push(data.responseData.translatedText);
  }
  return pieces.join(" ").replace(/\s+/g, " ").trim();
}

async function viaMyMemory(items: Item[], targets: Lang[]): Promise<Result> {
  const out: Result = Object.fromEntries(items.map((i) => [i.key, {}]));
  await Promise.all(
    items.flatMap((i) => targets.filter((t) => t !== i.lang).map(async (t) => {
      out[i.key][t] = await myMemoryOne(i.text, i.lang, t);
    })),
  );
  return out;
}
