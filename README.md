# RAG Service

API HTTP en **Node.js + Express** para RAG modular por **módulos** (LangChain.js + OpenAI). Incluye ingest de texto, consulta **RAG** o **agente** con herramientas, y **herramientas HTTP declarativas** por módulo (`services.tools`).

## Requisitos

- Node.js **18+**
- Cuenta OpenAI con **API key** ([API keys](https://platform.openai.com/api-keys))

## Instalación

```bash
npm install
cp .env.example .env
```

Edita `.env` y define al menos `OPENAI_API_KEY`.

## Ejecución local

```bash
npm run dev
```

Por defecto escucha en `http://0.0.0.0:8080` (configurable con `RAG_PORT` / `PORT`).

## Endpoints

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/health` | Comprobación de vida |
| `GET` | `/modules` | Lista módulos registrados |
| `POST` | `/modules` | Crea o actualiza un módulo (`module_id`, `name`, `description`, opcional `services`) |
| `POST` | `/ingest` | Ingiere texto en el vector store del módulo (`module_id`, `text`, opcional `metadata`, `chunk_size`, `chunk_overlap`) |
| `POST` | `/query` | Consulta (`query`, opcional `module_id`, `mode`: `rag` \| `agent`, `k`) |

### Ejemplo rápido

```bash
# Crear módulo
curl -X POST http://localhost:8080/modules \
  -H "Content-Type: application/json" \
  -d '{"module_id":"demo","name":"Demo","description":"Pruebas"}'

# Ingerir
curl -X POST http://localhost:8080/ingest \
  -H "Content-Type: application/json" \
  -d '{"module_id":"demo","text":"El producto X se activa con el botón verde."}'

# Consultar (RAG)
curl -X POST http://localhost:8080/query \
  -H "Content-Type: application/json" \
  -d '{"query":"¿Cómo activo el producto X?","module_id":"demo","mode":"rag","k":4}'
```

## Variables de entorno

| Variable | Obligatoria | Descripción |
|----------|-------------|-------------|
| `OPENAI_API_KEY` | Sí | Clave de la API OpenAI |
| `OPENAI_CHAT_MODEL` | No | Modelo de chat (default `gpt-4o`) |
| `OPENAI_EMBEDDING_MODEL` | No | Modelo de embeddings (default `text-embedding-3-small`) |
| `ROUTER_MODEL` | No | Modelo solo para el router de módulos |
| `RAG_PORT` / `PORT` | No | Puerto (default `8080`; `PORT` tiene prioridad si existe) |
| `RAG_HOST` | No | Host de bind (default `0.0.0.0`) |
| `CHROMA_URL` | No | URL de Chroma HTTP; sin ella se usa **memoria** (se pierde al reiniciar) |
| `RAG_DEBUG_HTTP` | No | `1` / `true`: log en consola de llamadas HTTP de `services.tools` (headers sensibles redactados) |

## Módulos y persistencia

- Los metadatos de módulos se guardan en **`data/modules.json`** (local).
- Los vectores: con **`CHROMA_URL`** persisten en Chroma; sin ella, **MemoryVectorStore** (solo en RAM del proceso).

## Herramientas HTTP por módulo (`services`)

En `POST /modules` puedes enviar `services.tools`: cada herramienta define `name`, `description`, `method`, `url` (placeholders `{param}`), `parameters` (array con `key`, `description`, `required`), `headers` (valores `env:NOMBRE_VAR` leen `process.env`).

Solo el modo **`agent`** en `/query` ejecuta esas herramientas (junto con búsqueda en el vector store).

## Vercel (despliegue serverless)

El proyecto incluye `api/index.js` y `vercel.json` para exponer la misma API en Vercel.

- Configura las variables de entorno en el panel de Vercel.
- En Vercel, los módulos se escriben bajo **`/tmp`** (evita FS de solo lectura; los datos **no** son persistencia de producción).
- Revisa **timeouts** del plan (consultas `agent` + OpenAI pueden ser largas).

**Root directory** en Vercel: raíz de este repo (si el repo contiene solo `rag-service`).

## Desarrollo

- **`npm run dev`**: servidor con `--watch`.
- **`npm start`**: servidor sin watch.

## Dependencias y npm

Existe `.npmrc` con `legacy-peer-deps=true` por compatibilidad de peers con el ecosistema LangChain.

## Licencia

ISC
