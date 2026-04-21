/**
 * RunPod proxy — GPU compute paid in USDC via FADP
 * Agent pays per job submission.
 */

import { Router, Request, Response } from "express";
import { fadpGate } from "../gate";

const RUNPOD_BASE = "https://api.runpod.io/v2";
const RUNPOD_GRAPHQL = "https://api.runpod.io/graphql";

export function runPodProxy(payTo: string, pricePerJob = "0.05"): Router {
  const router = Router();
  const apiKey = process.env.RUNPOD_API_KEY;

  if (!apiKey) {
    console.warn("[FADP Proxy] RUNPOD_API_KEY not set — /runpod routes disabled");
    return router;
  }

  const gate = fadpGate({
    amount: pricePerJob,
    token: "USDC",
    chain: "base",
    payTo,
    description: `RunPod GPU job ($${pricePerJob} USDC)`,
  });

  const headers = () => ({
    "Content-Type": "application/json",
    "Authorization": `Bearer ${apiKey}`,
  });

  // POST /runpod/:endpointId/run — submit async job
  router.post("/:endpointId/run", gate, async (req: Request, res: Response) => {
    try {
      const r = await fetch(`${RUNPOD_BASE}/${req.params.endpointId}/run`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify(req.body),
      });
      res.status(r.status).json(await r.json());
    } catch (err: any) {
      res.status(500).json({ error: "RunPod proxy error", detail: err?.message });
    }
  });

  // POST /runpod/:endpointId/runsync — submit sync job
  router.post("/:endpointId/runsync", gate, async (req: Request, res: Response) => {
    try {
      const r = await fetch(`${RUNPOD_BASE}/${req.params.endpointId}/runsync`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify(req.body),
      });
      res.status(r.status).json(await r.json());
    } catch (err: any) {
      res.status(500).json({ error: "RunPod proxy error", detail: err?.message });
    }
  });

  // GET /runpod/:endpointId/status/:jobId — free, no payment needed
  router.get("/:endpointId/status/:jobId", async (req: Request, res: Response) => {
    try {
      const r = await fetch(`${RUNPOD_BASE}/${req.params.endpointId}/status/${req.params.jobId}`, {
        headers: headers(),
      });
      res.status(r.status).json(await r.json());
    } catch (err: any) {
      res.status(500).json({ error: "RunPod status error", detail: err?.message });
    }
  });

  // POST /runpod/graphql — GraphQL API (list GPUs, pods, etc.) — free
  router.post("/graphql", async (req: Request, res: Response) => {
    try {
      const r = await fetch(RUNPOD_GRAPHQL, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify(req.body),
      });
      res.status(r.status).json(await r.json());
    } catch (err: any) {
      res.status(500).json({ error: "RunPod GraphQL error", detail: err?.message });
    }
  });

  return router;
}
