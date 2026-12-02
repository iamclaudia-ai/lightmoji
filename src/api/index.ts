import { Hono } from "hono";

const api = new Hono();

api.get("/health", (c) => c.json({ ok: true }));

export default api;
