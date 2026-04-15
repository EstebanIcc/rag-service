/**
 * Entrada serverless para Vercel (@vercel/node).
 * Las rutas siguen siendo /health, /query, etc. gracias a vercel.json rewrites.
 */
import { buildApp } from "../src/app.js";

const app = buildApp();
export default app;
