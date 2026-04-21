/**
 * Spheron proxy — decentralized compute paid in USDC via FADP
 * Agent pays per deployment.
 */

import { Router, Request, Response } from "express";
import { fadpGate } from "../gate";

const SPHERON_BASE = "https://api-v2.spheron.network";

export function spheronProxy(payTo: string, pricePerDeploy = "0.02"): Router {
  const router = Router();
  const apiKey = process.env.SPHERON_API_KEY;

  if (!apiKey) {
    console.warn("[FADP Proxy] SPHERON_API_KEY not set — /spheron routes disabled");
    return router;
  }

  const gate = fadpGate({
    amount: pricePerDeploy,
    token: "USDC",
    chain: "base",
    payTo,
    description: `Spheron compute deployment ($${pricePerDeploy} USDC)`,
  });

  const headers = () => ({
    "Content-Type": "application/json",
    "Authorization": `Bearer ${apiKey}`,
  });

  // GET /spheron/compute/machine-images — list available machines (free)
  router.get("/compute/machine-images", async (_req: Request, res: Response) => {
    try {
      const r = await fetch(`${SPHERON_BASE}/compute/machine-images`, { headers: headers() });
      res.status(r.status).json(await r.json());
    } catch (err: any) {
      res.status(500).json({ error: "Spheron machine-images error", detail: err?.message });
    }
  });

  // POST /spheron/compute/instance — create deployment (pay per deploy)
  router.post("/compute/instance", gate, async (req: Request, res: Response) => {
    try {
      const r = await fetch(`${SPHERON_BASE}/compute/instance`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify(req.body),
      });
      res.status(r.status).json(await r.json());
    } catch (err: any) {
      res.status(500).json({ error: "Spheron deploy error", detail: err?.message });
    }
  });

  // GET /spheron/compute/instance/:id — get deployment status (free)
  router.get("/compute/instance/:id", async (req: Request, res: Response) => {
    try {
      const r = await fetch(`${SPHERON_BASE}/compute/instance/${req.params.id}`, { headers: headers() });
      res.status(r.status).json(await r.json());
    } catch (err: any) {
      res.status(500).json({ error: "Spheron status error", detail: err?.message });
    }
  });

  // DELETE /spheron/compute/instance/:id — close deployment (free)
  router.delete("/compute/instance/:id", async (req: Request, res: Response) => {
    try {
      const r = await fetch(`${SPHERON_BASE}/compute/instance/${req.params.id}`, {
        method: "DELETE",
        headers: headers(),
      });
      res.status(r.status).json(await r.json());
    } catch (err: any) {
      res.status(500).json({ error: "Spheron delete error", detail: err?.message });
    }
  });

  return router;
}
