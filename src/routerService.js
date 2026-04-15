import { z } from "zod";

import { makeRouterModel } from "./embeddings.js";

export async function routeToModule(question, modules, cfg) {
  if (!modules.length) {
    throw new Error("No hay módulos registrados");
  }
  if (modules.length === 1) {
    return { module_id: modules[0].module_id, confidence: "alta" };
  }

  const ids = modules.map((m) => m.module_id);
  const RouteSchema = z.object({
    module_id: z.enum(ids),
    confidence: z.enum(["alta", "media", "baja"]).optional(),
  });

  const llm = makeRouterModel(cfg).withStructuredOutput(RouteSchema);
  const catalog = modules
    .map(
      (m) =>
        `- \`${m.module_id}\` — ${m.name || m.module_id}: ${m.description || "sin descripción"}`
    )
    .join("\n");

  const text = [
    "Eres un router de conocimiento. Elige exactamente un `module_id` de la lista según la intención del usuario.",
    "Si la pregunta es ambigua, elige el módulo más probable y marca confidence en baja.",
    "",
    "Módulos disponibles:",
    catalog,
    "",
    `Pregunta del usuario:\n${question}`,
  ].join("\n");

  return llm.invoke(text);
}
