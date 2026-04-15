import express from "express";

import { runAgent } from "./agentService.js";
import { getConfig } from "./config.js";
import { makeEmbeddings } from "./embeddings.js";
import { ingestPlainText } from "./ingest.js";
import {
  ensureModuleExists,
  getModule,
  listModules,
  upsertModule,
} from "./moduleRegistry.js";
import { runRag } from "./ragChain.js";
import { modulesForRouting } from "./serviceTools.js";
import { routeToModule } from "./routerService.js";
import { getVectorStore } from "./vectorStore.js";

let embeddingsCache;
let vectorStoreCache;

function getEmbeddingsAndStore(cfg) {
  if (!cfg.openaiApiKey) {
    throw new Error("Configura OPENAI_API_KEY en el entorno");
  }
  if (!embeddingsCache) {
    embeddingsCache = makeEmbeddings(cfg);
    vectorStoreCache = getVectorStore(embeddingsCache, cfg);
  }
  return { embeddings: embeddingsCache, vectorStorePromise: vectorStoreCache };
}

/**
 * App Express (misma API en local o en Vercel serverless).
 */
export function buildApp() {
  const cfg = getConfig();

  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/health", (_req, res) => {
    res.status(200).json({ ok: true, runtime: "nodejs" });
  });

  app.get("/modules", (_req, res) => {
    res.json({ modules: listModules() });
  });

  app.post("/modules", (req, res) => {
    try {
      const { module_id: moduleId, name, description, services } = req.body || {};
      if (!moduleId || typeof moduleId !== "string") {
        return res.status(400).json({ error: "module_id requerido" });
      }
      const info = upsertModule({
        module_id: moduleId.trim(),
        ...(name !== undefined ? { name } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(services !== undefined ? { services } : {}),
      });
      res.status(201).json(info);
    } catch (e) {
      res.status(500).json({ error: e?.message || String(e) });
    }
  });

  app.post("/ingest", async (req, res) => {
    try {
      const {
        module_id: moduleId,
        text,
        metadata,
        chunk_size: chunkSize,
        chunk_overlap: chunkOverlap,
      } = req.body || {};
      if (!moduleId || typeof moduleId !== "string") {
        return res.status(400).json({ error: "module_id requerido" });
      }
      if (!text || typeof text !== "string") {
        return res.status(400).json({ error: "text requerido" });
      }
      if (!ensureModuleExists(moduleId)) {
        return res
          .status(400)
          .json({ error: `Módulo desconocido: ${moduleId}. Créalo con POST /modules` });
      }
      const { vectorStorePromise } = getEmbeddingsAndStore(cfg);
      const vectorStore = await vectorStorePromise;
      const n = await ingestPlainText({
        moduleId,
        text,
        metadata: metadata && typeof metadata === "object" ? metadata : {},
        chunkSize: Number(chunkSize) || 1000,
        chunkOverlap: Number(chunkOverlap) || 150,
        vectorStore,
      });
      res.status(201).json({ ok: true, chunks: n, module_id: moduleId });
    } catch (e) {
      res.status(500).json({ error: e?.message || String(e) });
    }
  });

  app.post("/query", async (req, res) => {
    try {
      const {
        query,
        module_id: moduleIdIn,
        mode = "rag",
        k = 4,
      } = req.body || {};
      if (!query || typeof query !== "string") {
        return res.status(400).json({ error: "query requerido" });
      }

      const modules = listModules();
      let moduleId = moduleIdIn;
      let routedBy = "router";

      if (moduleId && typeof moduleId === "string") {
        routedBy = "user";
        if (!getModule(moduleId)) {
          return res.status(400).json({ error: `Módulo desconocido: ${moduleId}` });
        }
      } else {
        const route = await routeToModule(query, modulesForRouting(modules), cfg);
        moduleId = route.module_id;
        if (!getModule(moduleId)) {
          return res.status(500).json({
            error: `El router devolvió un module_id inválido: ${moduleId}`,
          });
        }
      }

      const { vectorStorePromise } = getEmbeddingsAndStore(cfg);
      const vectorStore = await vectorStorePromise;
      const ki = Math.min(20, Math.max(1, Number(k) || 4));

      let answer;
      let sources;
      if (mode === "agent") {
        ({ answer, sources } = await runAgent(
          query,
          moduleId,
          cfg,
          vectorStore,
          ki
        ));
      } else {
        ({ answer, sources } = await runRag(query, moduleId, cfg, vectorStore, ki));
      }

      res.json({
        answer,
        module_id: moduleId,
        mode,
        routed_by: routedBy,
        sources,
      });
    } catch (e) {
      res.status(500).json({ error: e?.message || String(e) });
    }
  });

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  return app;
}
