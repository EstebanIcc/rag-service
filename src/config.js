import dotenv from "dotenv";

dotenv.config();

export function getConfig() {
  return {
    openaiApiKey: process.env.OPENAI_API_KEY || "",
    openaiChatModel: process.env.OPENAI_CHAT_MODEL || "gpt-4o",
    openaiEmbeddingModel: process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
    routerModel: process.env.ROUTER_MODEL || "",
    chromaUrl: process.env.CHROMA_URL || "",
    port: Number(process.env.PORT || process.env.RAG_PORT || 8080),
    host: process.env.RAG_HOST || "0.0.0.0",
  };
}

export function routerChatModel(cfg) {
  return cfg.routerModel || cfg.openaiChatModel;
}
