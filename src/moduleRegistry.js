import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
// En Vercel el FS del proyecto es de solo lectura; /tmp es escribible (datos efímeros entre invocaciones).
const dataDir = process.env.VERCEL
  ? join("/tmp", "rag-service-data")
  : join(__dirname, "..", "data");
const path = join(dataDir, "modules.json");

const defaults = () => ({
  modules: [
    {
      module_id: "soporte_tecnico",
      name: "Soporte técnico",
      description:
        "Problemas técnicos, integraciones, APIs, errores y troubleshooting.",
    },
    {
      module_id: "politicas",
      name: "Políticas y legal",
      description: "Políticas internas, cumplimiento, términos y privacidad.",
    },
  ],
});

function load() {
  if (!existsSync(path)) {
    mkdirSync(dataDir, { recursive: true });
    const seed = defaults();
    writeFileSync(path, JSON.stringify(seed, null, 2), "utf8");
    return seed.modules;
  }
  try {
    const raw = JSON.parse(readFileSync(path, "utf8"));
    return Array.isArray(raw.modules) ? raw.modules : defaults().modules;
  } catch {
    return defaults().modules;
  }
}

let cache = load();

export function listModules() {
  return [...cache];
}

export function getModule(moduleId) {
  return cache.find((m) => m.module_id === moduleId) || null;
}

export function upsertModule(patch) {
  const id = patch.module_id;
  const i = cache.findIndex((m) => m.module_id === id);
  const prev = i >= 0 ? cache[i] : {};

  const merged = {
    module_id: id,
    name: patch.name !== undefined ? patch.name : prev.name ?? "",
    description:
      patch.description !== undefined ? patch.description : prev.description ?? "",
  };

  if (patch.services !== undefined) {
    merged.services = patch.services;
  } else if (prev.services !== undefined) {
    merged.services = prev.services;
  }

  if (i >= 0) cache[i] = merged;
  else cache.push(merged);

  mkdirSync(dataDir, { recursive: true });
  writeFileSync(path, JSON.stringify({ modules: cache }, null, 2), "utf8");
  return merged;
}

export function ensureModuleExists(moduleId) {
  return cache.some((m) => m.module_id === moduleId);
}
