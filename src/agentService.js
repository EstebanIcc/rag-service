import { AgentExecutor, createToolCallingAgent } from "langchain/agents";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { DynamicTool } from "@langchain/core/tools";
import { tool } from "@langchain/core/tools";
import { z } from "zod";

import { makeChatModel } from "./embeddings.js";
import { getModule } from "./moduleRegistry.js";
import { buildToolsFromModuleServices } from "./serviceTools.js";
import { retrieverForModule } from "./vectorStore.js";

export async function runAgent(question, moduleId, cfg, vectorStore, k) {
  const retriever = retrieverForModule(vectorStore, moduleId, k);
  const mod = getModule(moduleId);
  let serviceTools = [];
  try {
    serviceTools = buildToolsFromModuleServices(mod);
  } catch (e) {
    throw new Error(
      `Configuración inválida en services del módulo "${moduleId}": ${e?.message || e}`
    );
  }

  const buscarConocimiento = tool(
    async ({ consulta }) => {
      const docs = await retriever.invoke(consulta);
      if (!docs.length) return "(Sin resultados en la base de conocimiento.)";
      return docs.map((d, i) => `[${i + 1}] ${d.pageContent}`).join("\n\n");
    },
    {
      name: "buscar_conocimiento",
      description:
        "Busca fragmentos relevantes en la base de conocimiento del módulo actual.",
      schema: z.object({
        consulta: z.string().describe("Texto de búsqueda semántica"),
      }),
    }
  );

  const fechaHoraUtc = new DynamicTool({
    name: "fecha_hora_utc",
    description: "Devuelve la fecha y hora actual en UTC (ISO 8601).",
    func: async () => new Date().toISOString(),
  });

  const tools = [buscarConocimiento, fechaHoraUtc, ...serviceTools];
  const llm = makeChatModel(cfg, { temperature: 0.1 });

  const extraToolsHint =
    serviceTools.length > 0
      ? "Este módulo incluye herramientas HTTP para llamar APIs externas cuando la pregunta lo requiera; úsalas con los argumentos que pide cada herramienta. "
      : "";

  const prompt = ChatPromptTemplate.fromMessages([
    [
      "system",
      "Eres un asistente de soporte con herramientas. " +
        "Para documentación o procedimientos usa `buscar_conocimiento`. " +
        "Para la hora actual usa `fecha_hora_utc`. " +
        extraToolsHint +
        "Responde en el idioma del usuario.",
    ],
    ["human", "{input}"],
    ["placeholder", "{agent_scratchpad}"],
  ]);

  const agent = createToolCallingAgent({ llm, tools, prompt });
  const executor = new AgentExecutor({
    agent,
    tools,
    maxIterations: 8,
  });

  const out = await executor.invoke({ input: question });
  const answer = String(out.output ?? "");

  const docs = await retriever.invoke(question);
  const sources = docs.map((d) => {
    const text = d.pageContent || "";
    return {
      snippet: text.length > 400 ? `${text.slice(0, 400)}…` : text,
      metadata: { ...(d.metadata || {}) },
    };
  });

  return { answer, sources };
}
