import { tool } from "@langchain/core/tools";
import { z } from "zod";

/**
 * Catálogo mínimo para el router (sin exponer URLs ni headers de servicios).
 */
export function modulesForRouting(modules) {
  return modules.map((m) => ({
    module_id: m.module_id,
    name: m.name,
    description: m.description,
  }));
}

function isDebugHttp() {
  const v = (process.env.RAG_DEBUG_HTTP || "").toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

/** Valores de cabeceras sensibles no se loguean en claro. */
function redactHeadersForLog(headers) {
  const sensitiveKey = /^(authorization|x-api-key|api-key|cookie|set-cookie)$/i;
  const out = {};
  for (const [k, v] of Object.entries(headers || {})) {
    if (sensitiveKey.test(k)) {
      out[k] = "***REDACTED***";
    } else {
      out[k] = String(v);
    }
  }
  return out;
}

function shellSingleQuote(s) {
  return `'${String(s).replace(/'/g, `'\"'\"'`)}'`;
}

function logOutgoingHttp(safeName, method, finalUrl, headers, body, merged) {
  if (!isDebugHttp()) return;
  // eslint-disable-next-line no-console
  console.log(
    `[RAG HTTP] tool=${safeName} args=${JSON.stringify(merged)}`
  );
  const redacted = redactHeadersForLog(headers);
  const parts = [
    `curl --request ${method}`,
    `--url ${shellSingleQuote(finalUrl)}`,
  ];
  for (const [k, v] of Object.entries(redacted)) {
    parts.push(`--header ${shellSingleQuote(`${k}: ${v}`)}`);
  }
  if (body) {
    parts.push(`--data ${shellSingleQuote(body)}`);
  }
  // eslint-disable-next-line no-console
  console.log(`[RAG HTTP] equivalente curl:\n${parts.join(" \\\n  ")}`);
}

function resolveHeaderValue(v) {
  if (typeof v !== "string") return String(v);
  const s = v.trim();
  if (s.startsWith("env:")) {
    const key = s.slice(4).trim();
    return process.env[key] ?? "";
  }
  return v;
}

function applyTemplate(str, args) {
  let out = str;
  for (const [k, val] of Object.entries(args)) {
    out = out.split(`{${k}}`).join(String(val));
  }
  return out;
}

function applyUrlTemplate(url, args) {
  let out = url;
  for (const [k, val] of Object.entries(args)) {
    out = out.split(`{${k}}`).join(encodeURIComponent(String(val)));
  }
  const open = out.indexOf("{");
  if (open !== -1) {
    throw new Error(`Faltan parámetros en la URL (placeholder sin reemplazar)`);
  }
  if (!/^https?:\/\//i.test(out)) {
    throw new Error("URL resultante debe ser http o https");
  }
  return out;
}

function validateToolDef(t, index) {
  const label = `services.tools[${index}]`;
  if (!t?.name || typeof t.name !== "string") {
    throw new Error(`${label}: "name" requerido`);
  }
  const safeName = String(t.name).trim().toLowerCase().replace(/-/g, "_");
  if (!/^[a-z][a-z0-9_]*$/.test(safeName)) {
    throw new Error(
      `${label}: "name" debe ser snake_case (letras minúsculas, números, _)`
    );
  }
  if (!t.url || typeof t.url !== "string") {
    throw new Error(`${label}: "url" requerido`);
  }
  if (!/^https?:\/\//i.test(t.url.trim())) {
    throw new Error(`${label}: "url" debe empezar por http:// o https://`);
  }
  const m = String(t.method || "GET").toUpperCase();
  if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(m)) {
    throw new Error(`${label}: method no soportado: ${m}`);
  }
  return { safeName, method: m };
}

/**
 * Construye herramientas LangChain desde module.services.tools.
 *
 * Formato por herramienta:
 * {
 *   "name": "buscar_usuario",
 *   "description": "Consulta usuario por email",
 *   "method": "GET",
 *   "url": "https://api.ejemplo.com/users?email={email}",
 *   "parameters": [{ "key": "email", "description": "Correo", "required": true }],
 *   "headers": { "x-api-key": "env:MI_API_KEY" },
 *   "bodyTemplate": "{\"id\":\"{ticket_id}\"}"
 * }
 *
 * En headers, valores que empiezan por "env:NOMBRE" se leen de process.env.
 */
export function buildToolsFromModuleServices(module) {
  const raw = module?.services?.tools;
  if (!Array.isArray(raw) || raw.length === 0) return [];

  return raw.map((def, index) => {
    const { safeName, method } = validateToolDef(def, index);
    const params = Array.isArray(def.parameters) ? def.parameters : [];
    const shape = {};
    for (const p of params) {
      if (!p?.key || typeof p.key !== "string") continue;
      const desc = p.description || p.key;
      shape[p.key] =
        p.required === false
          ? z.string().optional().describe(desc)
          : z.string().describe(desc);
    }
    const schema = z.object(shape);

    return tool(
      async (args) => {
        const merged = args && typeof args === "object" ? { ...args } : {};
        try {
          const finalUrl = applyUrlTemplate(String(def.url).trim(), merged);
          const headers = {};
          if (def.headers && typeof def.headers === "object") {
            for (const [hk, hv] of Object.entries(def.headers)) {
              headers[hk] = resolveHeaderValue(hv);
            }
          }
          if (["POST", "PUT", "PATCH", "DELETE"].includes(method) && def.bodyTemplate) {
            if (!headers["Content-Type"] && !headers["content-type"]) {
              headers["Content-Type"] = "application/json";
            }
          }

          const init = {
            method,
            headers,
            signal: AbortSignal.timeout(30_000),
          };

          if (["POST", "PUT", "PATCH", "DELETE"].includes(method) && def.bodyTemplate) {
            init.body = applyTemplate(String(def.bodyTemplate), merged);
          }

          logOutgoingHttp(safeName, method, finalUrl, headers, init.body, merged);

          const res = await fetch(finalUrl, init);
          const text = await res.text();
          if (isDebugHttp()) {
            // eslint-disable-next-line no-console
            console.log(
              `[RAG HTTP] tool=${safeName} response status=${res.status} body_preview=${JSON.stringify(text.slice(0, 500))}`
            );
          }
          if (!res.ok) {
            return `HTTP ${res.status}: ${text.slice(0, 2000)}`;
          }
          return text.length > 8000 ? `${text.slice(0, 8000)}…` : text;
        } catch (e) {
          if (isDebugHttp()) {
            // eslint-disable-next-line no-console
            console.error(`[RAG HTTP] tool=${safeName} error`, e);
          }
          return `Error en llamada HTTP (${safeName}): ${e?.message || String(e)}`;
        }
      },
      {
        name: safeName,
        description:
          typeof def.description === "string" && def.description.trim()
            ? def.description.trim()
            : `Invoca el servicio HTTP configurado para el módulo (${method}).`,
        schema,
      }
    );
  });
}
