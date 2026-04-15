import { MemoryVectorStore } from "langchain/vectorstores/memory";

/** Singleton: mismo índice en memoria o Chroma remoto según CHROMA_URL */
let singleton = null;

export async function getVectorStore(embeddings, cfg) {
  if (singleton) return singleton;

  if (cfg.chromaUrl) {
    const { Chroma } = await import("@langchain/community/vectorstores/chroma");
    singleton = new Chroma(embeddings, {
      collectionName: "rag_knowledge",
      url: cfg.chromaUrl,
    });
    return singleton;
  }

  singleton = new MemoryVectorStore(embeddings);
  return singleton;
}

export function retrieverForModule(vectorStore, moduleId, k) {
  const storeType =
    typeof vectorStore._vectorstoreType === "function"
      ? vectorStore._vectorstoreType()
      : "";

  // MemoryVectorStore: el filtro debe ser (doc) => boolean (LangChain 0.3).
  // Chroma: acepta objeto `where` en metadata.
  if (storeType === "memory") {
    return vectorStore.asRetriever({
      k,
      filter: (doc) => doc?.metadata?.module_id === moduleId,
    });
  }

  return vectorStore.asRetriever({
    k,
    filter: { module_id: moduleId },
  });
}
