import { OpenAIEmbeddings } from "@langchain/openai";
import { ChatOpenAI } from "@langchain/openai";

import { routerChatModel } from "./config.js";

export function makeEmbeddings(cfg) {
  if (!cfg.openaiApiKey) {
    throw new Error("OPENAI_API_KEY es requerido");
  }
  return new OpenAIEmbeddings({
    apiKey: cfg.openaiApiKey,
    model: cfg.openaiEmbeddingModel,
  });
}

export function makeChatModel(cfg, overrides = {}) {
  if (!cfg.openaiApiKey) {
    throw new Error("OPENAI_API_KEY es requerido");
  }
  return new ChatOpenAI({
    apiKey: cfg.openaiApiKey,
    model: cfg.openaiChatModel,
    temperature: 0.2,
    ...overrides,
  });
}

export function makeRouterModel(cfg) {
  if (!cfg.openaiApiKey) {
    throw new Error("OPENAI_API_KEY es requerido");
  }
  return new ChatOpenAI({
    apiKey: cfg.openaiApiKey,
    model: routerChatModel(cfg),
    temperature: 0,
  });
}
