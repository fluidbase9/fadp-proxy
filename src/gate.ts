/**
 * FADP gate middleware for the proxy server.
 * Inline implementation — no dependency on fluid-fadp package
 * so this server is self-contained.
 */

import { randomBytes } from "crypto";
import type { Request, Response, NextFunction } from "express";

const FADP_VERIFY_URL = process.env.FADP_VERIFY_URL || "https://fluidnative.com/v1/fadp/verify";

// In-memory nonce store: nonce → expiry timestamp
const nonceStore = new Map<string, number>();
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of nonceStore) if (v < now) nonceStore.delete(k);
}, 60_000);

export interface GateConfig {
  amount: string;
  token?: string;
  chain?: string;
  payTo: string;
  description?: string;
  ttlSeconds?: number;
}

async function verifyOnChain(
  txHash: string,
  payTo: string,
  amount: string,
  token: string,
  chain: string
): Promise<{ verified: boolean; error?: string }> {
  try {
    const r = await fetch(FADP_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ txHash, payTo, amount, token, chain }),
    });
    return await r.json() as { verified: boolean; error?: string };
  } catch {
    return { verified: false, error: "Verification service unreachable" };
  }
}

export function fadpGate(config: GateConfig) {
  const token  = config.token  ?? "USDC";
  const chain  = config.chain  ?? "base";
  const ttl    = config.ttlSeconds ?? 300;

  return async (req: Request, res: Response, next: NextFunction) => {
    const proofHeader = req.headers["x-fadp-proof"] as string | undefined;

    if (!proofHeader) {
      const nonce   = randomBytes(16).toString("hex");
      const expires = Math.floor(Date.now() / 1000) + ttl;
      nonceStore.set(nonce, expires * 1000);

      res.setHeader("Access-Control-Expose-Headers", "X-FADP-Required");
      res.setHeader("X-FADP-Required", JSON.stringify({
        version: "1.0",
        amount: config.amount,
        token,
        chain,
        payTo: config.payTo,
        description: config.description ?? "API access",
        nonce,
        expires,
        verifyUrl: FADP_VERIFY_URL,
      }));
      return res.status(402).json({
        error: "Payment required",
        protocol: "FADP/1.0",
        amount: config.amount,
        token,
        chain,
        description: config.description,
        hint: "Install fluid-wallet-agentkit and set fadp:true — https://www.npmjs.com/package/fluid-wallet-agentkit",
      });
    }

    let proof: { txHash: string; nonce: string; timestamp: number };
    try {
      proof = JSON.parse(proofHeader);
    } catch {
      return res.status(400).json({ error: "Invalid X-FADP-Proof — must be JSON" });
    }

    const expiry = nonceStore.get(proof.nonce);
    if (!expiry || Date.now() > expiry) {
      return res.status(402).json({ error: "Nonce expired or unknown — request a new challenge" });
    }

    const age = Math.floor(Date.now() / 1000) - proof.timestamp;
    if (age > 300 || age < -60) {
      return res.status(402).json({ error: "Proof timestamp out of range" });
    }

    const result = await verifyOnChain(proof.txHash, config.payTo, config.amount, token, chain);
    if (!result.verified) {
      return res.status(402).json({ error: "Payment verification failed", detail: result.error });
    }

    nonceStore.delete(proof.nonce);
    (req as any).fadpPayment = { txHash: proof.txHash, amount: config.amount, token };
    next();
  };
}
