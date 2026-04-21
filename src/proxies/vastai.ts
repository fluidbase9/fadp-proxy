/**
 * Vast.ai proxy — GPU marketplace paid in USDC via FADP
 * Agent pays per instance creation.
 */

import { Router, Request, Response } from "express";
import { fadpGate } from "../gate";

const VASTAI_BASE = "https://console.vast.ai/api/v0";

export function vastAiProxy(payTo: string, pricePerInstance = "0.10"): Router {
  const router = Router();
  const apiKey = process.env.VASTAI_API_KEY;

  if (!apiKey) {
    console.warn("[FADP Proxy] VASTAI_API_KEY not set — /vastai routes disabled");
    return router;
  }

  const gate = fadpGate({
    amount: pricePerInstance,
    token: "USDC",
    chain: "base",
    payTo,
    description: `Vast.ai GPU instance ($${pricePerInstance} USDC)`,
  });

  const headers = () => ({
    "Content-Type": "application/json",
    "Authorization": `Bearer ${apiKey}`,
  });

  // GET /vastai/bundles — search available GPU offers (free)
  router.get("/bundles", async (req: Request, res: Response) => {
    try {
      const params = new URLSearchParams(req.query as Record<string, string>);
      const r = await fetch(`${VASTAI_BASE}/bundles?${params}`, { headers: headers() });
      res.status(r.status).json(await r.json());
    } catch (err: any) {
      res.status(500).json({ error: "Vast.ai bundles error", detail: err?.message });
    }
  });

  // PUT /vastai/asks/:id — create/bid on an instance (pay per creation)
  router.put("/asks/:id", gate, async (req: Request, res: Response) => {
    try {
      const r = await fetch(`${VASTAI_BASE}/asks/${req.params.id}/`, {
        method: "PUT",
        headers: headers(),
        body: JSON.stringify(req.body),
      });
      res.status(r.status).json(await r.json());
    } catch (err: any) {
      res.status(500).json({ error: "Vast.ai create instance error", detail: err?.message });
    }
  });

  // GET /vastai/instances — list your instances (free)
  router.get("/instances", async (_req: Request, res: Response) => {
    try {
      const r = await fetch(`${VASTAI_BASE}/instances/?owner=me`, { headers: headers() });
      res.status(r.status).json(await r.json());
    } catch (err: any) {
      res.status(500).json({ error: "Vast.ai instances error", detail: err?.message });
    }
  });

  // DELETE /vastai/instances/:id — destroy instance (free)
  router.delete("/instances/:id", async (req: Request, res: Response) => {
    try {
      const r = await fetch(`${VASTAI_BASE}/instances/${req.params.id}/`, {
        method: "DELETE",
        headers: headers(),
      });
      res.status(r.status).json(await r.json());
    } catch (err: any) {
      res.status(500).json({ error: "Vast.ai destroy error", detail: err?.message });
    }
  });

  return router;
}
