import { Router } from "express";
import Anthropic from "@anthropic-ai/sdk";

const router = Router();

const anthropic = new Anthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY || "dummy",
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
});

router.post("/claude", async (req, res) => {
  try {
    const { system, user, maxTok, model } = req.body as {
      system: string;
      user: string;
      maxTok?: number;
      model?: string;
    };

    if (!user) {
      res.status(400).json({ error: "user message is required" });
      return;
    }

    const message = await anthropic.messages.create({
      model: model || "claude-sonnet-4-6",
      max_tokens: maxTok || 900,
      system: system || "",
      messages: [{ role: "user", content: user }],
    });

    const text = message.content
      .filter((b) => b.type === "text")
      .map((b) => (b as { type: "text"; text: string }).text)
      .join("");

    res.json({ text });
  } catch (err: any) {
    req.log.error({ err }, "Claude proxy error");
    res.status(500).json({ error: err.message || "Claude request failed" });
  }
});

export default router;
