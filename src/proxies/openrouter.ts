/**
 * OpenRouter proxy — LLM API calls paid in USDC via FADP
 * Agent pays per-call. Supports all OpenRouter models.
 * Supports streaming (SSE).
 */

import { Router, Request, Response } from "express";
import { fadpGate } from "../gate";

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";

export function openRouterProxy(payTo: string, pricePerCall = "0.001"): Router {
  const router = Router();
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    console.warn("[FADP Proxy] OPENROUTER_API_KEY not set — /openrouter routes disabled");
    return router;
  }

  const gate = fadpGate({
    amount: pricePerCall,
    token: "USDC",
    chain: "base",
    payTo,
    description: `OpenRouter LLM call ($${pricePerCall} USDC)`,
  });

  // POST /openrouter/chat/completions
  router.post("/chat/completions", gate, async (req: Request, res: Response) => {
    try {
      const upstream = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://fluidnative.com",
          "X-Title": "Fluid FADP Proxy",
        },
        body: JSON.stringify(req.body),
      });

      // Handle SSE streaming
      if (req.body?.stream) {
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        const reader = (upstream.body as any)?.getReader?.();
        if (reader) {
          const decoder = new TextDecoder();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(decoder.decode(value));
          }
          return res.end();
        }
      }

      const data = await upstream.json();
      res.status(upstream.status).json(data);
    } catch (err: any) {
      res.status(500).json({ error: "OpenRouter proxy error", detail: err?.message });
    }
  });

  // GET /openrouter/models
  router.get("/models", async (_req: Request, res: Response) => {
    try {
      const r = await fetch(`${OPENROUTER_BASE}/models`, {
        headers: { "Authorization": `Bearer ${apiKey}` },
      });
      res.status(r.status).json(await r.json());
    } catch (err: any) {
      res.status(500).json({ error: "Models fetch failed", detail: err?.message });
    }
  });

  return router;
}
