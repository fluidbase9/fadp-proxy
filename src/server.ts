import "dotenv/config";
import express from "express";
import cors from "cors";
import { openRouterProxy } from "./proxies/openrouter";
import { runPodProxy }     from "./proxies/runpod";
import { vastAiProxy }     from "./proxies/vastai";
import { spheronProxy }    from "./proxies/spheron";

const app  = express();
const PORT = parseInt(process.env.PORT || "4000", 10);

// ── wallet address that receives USDC payments ──────────────────────────────
const WALLET = process.env.FLUID_WALLET_ADDRESS;
if (!WALLET) {
  console.error("ERROR: FLUID_WALLET_ADDRESS not set in .env");
  console.error("This is the address that receives USDC from agents paying for services.");
  process.exit(1);
}

// ── pricing (override in .env) ───────────────────────────────────────────────
const PRICE_OPENROUTER = process.env.PRICE_OPENROUTER || "0.001"; // per LLM call
const PRICE_RUNPOD     = process.env.PRICE_RUNPOD     || "0.05";  // per job
const PRICE_VASTAI     = process.env.PRICE_VASTAI     || "0.10";  // per instance
const PRICE_SPHERON    = process.env.PRICE_SPHERON    || "0.02";  // per deploy

app.use(cors());
app.use(express.json({ limit: "10mb" }));

// ── health + discovery ───────────────────────────────────────────────────────
app.get("/", (_req, res) => {
  res.json({
    name: "Fluid FADP Proxy",
    protocol: "FADP/1.0",
    version: "1.0.0",
    description: "Pay for AI services in USDC. Powered by Fluid Wallet.",
    services: {
      openrouter: {
        enabled: !!process.env.OPENROUTER_API_KEY,
        base: "/openrouter",
        pricePerCall: `${PRICE_OPENROUTER} USDC`,
        endpoints: ["POST /openrouter/chat/completions", "GET /openrouter/models"],
      },
      runpod: {
        enabled: !!process.env.RUNPOD_API_KEY,
        base: "/runpod",
        pricePerJob: `${PRICE_RUNPOD} USDC`,
        endpoints: ["POST /runpod/:endpointId/run", "POST /runpod/:endpointId/runsync"],
      },
      vastai: {
        enabled: !!process.env.VASTAI_API_KEY,
        base: "/vastai",
        pricePerInstance: `${PRICE_VASTAI} USDC`,
        endpoints: ["GET /vastai/bundles", "PUT /vastai/asks/:id"],
      },
      spheron: {
        enabled: !!process.env.SPHERON_API_KEY,
        base: "/spheron",
        pricePerDeploy: `${PRICE_SPHERON} USDC`,
        endpoints: ["POST /spheron/compute/instance"],
      },
    },
    payment: {
      protocol: "FADP/1.0",
      token: "USDC",
      chain: "base",
      receivingAddress: WALLET,
      sdk: "npm install fluid-wallet-agentkit",
      docs: "https://fluidnative.com/fadp",
    },
    howToPay: [
      "1. Install: npm install fluid-wallet-agentkit",
      "2. Create agent: new FluidAgent({ apiKey: 'fwag_...', fadp: true })",
      "3. Call: agent.fetch('http://this-server/openrouter/chat/completions', ...)",
      "4. Agent pays automatically in USDC on Base",
    ],
  });
});

// ── service routes ───────────────────────────────────────────────────────────
app.use("/openrouter", openRouterProxy(WALLET, PRICE_OPENROUTER));
app.use("/runpod",     runPodProxy(WALLET, PRICE_RUNPOD));
app.use("/vastai",     vastAiProxy(WALLET, PRICE_VASTAI));
app.use("/spheron",    spheronProxy(WALLET, PRICE_SPHERON));

// ── start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log("\n╔══════════════════════════════════════════════════╗");
  console.log("║      Fluid FADP Proxy  —  FADP/1.0              ║");
  console.log("╚══════════════════════════════════════════════════╝\n");
  console.log(`  Listening on     http://localhost:${PORT}`);
  console.log(`  Receiving USDC   ${WALLET}\n`);
  console.log("  Services enabled:");
  if (process.env.OPENROUTER_API_KEY) console.log(`    ✅ OpenRouter  →  ${PRICE_OPENROUTER} USDC / call`);
  else                                console.log("    ⚠️  OpenRouter  →  OPENROUTER_API_KEY not set");
  if (process.env.RUNPOD_API_KEY)     console.log(`    ✅ RunPod      →  ${PRICE_RUNPOD} USDC / job`);
  else                                console.log("    ⚠️  RunPod      →  RUNPOD_API_KEY not set");
  if (process.env.VASTAI_API_KEY)     console.log(`    ✅ Vast.ai     →  ${PRICE_VASTAI} USDC / instance`);
  else                                console.log("    ⚠️  Vast.ai     →  VASTAI_API_KEY not set");
  if (process.env.SPHERON_API_KEY)    console.log(`    ✅ Spheron     →  ${PRICE_SPHERON} USDC / deploy`);
  else                                console.log("    ⚠️  Spheron     →  SPHERON_API_KEY not set");
  console.log("\n  Agent usage:");
  console.log("    npm install fluid-wallet-agentkit");
  console.log("    const agent = new FluidAgent({ apiKey: 'fwag_...', fadp: true })");
  console.log(`    await agent.fetch('http://localhost:${PORT}/openrouter/chat/completions', ...)\n`);
});

export default app;
