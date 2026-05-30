import { z } from "zod";

const geminiResponseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({
          parts: z.array(z.object({ text: z.string().optional() })).optional(),
        }),
      }),
    )
    .optional(),
});

const listModelsSchema = z.object({
  models: z
    .array(
      z.object({
        name: z.string(),
        supportedGenerationMethods: z.array(z.string()).optional(),
      }),
    )
    .optional(),
});

type ListedModel = {
  name: string;
  supportedGenerationMethods?: string[];
};

function isModelNotFoundMessage(msg: string) {
  return (
    msg.includes("is not found for API version") ||
    msg.includes("NOT_FOUND") ||
    msg.includes("models/") ||
    msg.includes("ModelService.ListModels")
  );
}

function pickModelFromList(models: Array<ListedModel>) {
  const supportsGenerate = models.filter((m) =>
    (m.supportedGenerationMethods ?? []).includes("generateContent"),
  );

  const prefer = ["flash", "gemini-2", "gemini-1.5", "pro"];

  const scored = supportsGenerate
    .map((m) => ({
      name: m.name,
      score: prefer.reduce((acc, token, idx) => {
        if (m.name.toLowerCase().includes(token)) return acc + (prefer.length - idx) * 10;
        return acc;
      }, 0),
    }))
    .sort((a, b) => b.score - a.score);

  return scored[0]?.name ?? null;
}

declare global {
  var __geminiModelCache: Map<string, string> | undefined;
}

const modelCache = globalThis.__geminiModelCache ?? new Map<string, string>();
globalThis.__geminiModelCache = modelCache;

async function listModels(apiKey: string) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
      apiKey,
    )}`,
    { method: "GET" },
  );

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `Gemini listModels error: ${res.status}`);
  }

  const json = listModelsSchema.parse(await res.json());
  return json.models ?? [];
}

export async function geminiGenerateText(args: {
  apiKey: string;
  prompt: string;
  model?: string;
}) {
  const cached = modelCache.get(args.apiKey);
  const initialModel = args.model || cached || "gemini-2.5-flash";

  async function call(modelName: string) {
    const fullName = modelName.startsWith("models/") ? modelName : `models/${modelName}`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/${fullName}:generateContent?key=${encodeURIComponent(
        args.apiKey,
      )}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: args.prompt }] }],
        }),
      },
    );

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(text || `Gemini error: ${res.status}`);
    }

    const json = geminiResponseSchema.parse(await res.json());
    const parts = json.candidates?.[0]?.content.parts ?? [];
    return parts.map((p) => p.text ?? "").join("");
  }

  try {
    const text = await call(initialModel);
    modelCache.set(args.apiKey, initialModel);
    return text;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (!isModelNotFoundMessage(msg)) throw e;

    const models = await listModels(args.apiKey);
    const picked = pickModelFromList(models);
    if (!picked) throw e;

    const text = await call(picked);
    modelCache.set(args.apiKey, picked);
    return text;
  }
}

