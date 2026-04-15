import { ChatPromptTemplate } from "@langchain/core/prompts";
import { createStuffDocumentsChain } from "langchain/chains/combine_documents";
import { createRetrievalChain } from "langchain/chains/retrieval";

import { makeChatModel } from "./embeddings.js";
import { retrieverForModule } from "./vectorStore.js";

export async function runRag(question, moduleId, cfg, vectorStore, k) {
  const retriever = retrieverForModule(vectorStore, moduleId, k);
  const llm = makeChatModel(cfg);

  const prompt = ChatPromptTemplate.fromMessages([
    [
      "system",
      "Eres un asistente de soporte. Responde usando SOLO el contexto recuperado. " +
        "Si el contexto no alcanza, dilo con claridad y sugiere qué información falta. " +
        "Responde en el mismo idioma que la pregunta.",
    ],
    ["human", "Contexto:\n{context}\n\nPregunta: {input}"],
  ]);

  const combineDocsChain = await createStuffDocumentsChain({ llm, prompt });
  const retrievalChain = await createRetrievalChain({
    retriever,
    combineDocsChain,
  });

  const result = await retrievalChain.invoke({ input: question });
  const answer = result.answer ?? "";

  const docs = await retriever.invoke(question);
  const sources = docs.map((d) => {
    const text = d.pageContent || "";
    return {
      snippet: text.length > 400 ? `${text.slice(0, 400)}…` : text,
      metadata: { ...(d.metadata || {}) },
    };
  });

  return { answer: String(answer), sources };
}
