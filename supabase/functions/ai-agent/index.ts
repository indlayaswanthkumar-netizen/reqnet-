// Supabase Edge Function: ai-agent
// Runs a specialized disaster-relief agent using server-side GEMINI_API_KEY
// with deterministic rule-based fallback if Gemini is unavailable.

import { serve } from "https://deno.land/std@0.208.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Authorization header required" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { agentName, payload } = await req.json();
    const geminiKey = Deno.env.get("GEMINI_API_KEY");
    const startedAt = Date.now();

    if (geminiKey) {
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=${geminiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `You are ${agentName} in RESQNET AI, an emergency disaster relief coordination system. Analyze the structured input and return strict JSON with fields: classification, summary, recommendations (string array), priority, confidenceNote. Never claim estimates are verified facts or that a route is guaranteed safe.\n\nInput:\n${JSON.stringify(payload)}`,
                    },
                  ],
                },
              ],
              generationConfig: { responseMimeType: "application/json" },
            }),
          }
        );

        if (resp.ok) {
          const json = await resp.json();
          const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
          const parsed = JSON.parse(rawText);
          return new Response(
            JSON.stringify({
              agentName,
              executionMode: "GEMINI_API",
              dataSourceLabel: "AI GENERATED",
              durationMs: Date.now() - startedAt,
              output: parsed,
            }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      } catch {
        // Fall through cleanly to deterministic rule-based fallback
      }
    }

    // Rule-based deterministic fallback
    return new Response(
      JSON.stringify({
        agentName,
        executionMode: "RULE-BASED FALLBACK",
        dataSourceLabel: "AI GENERATED",
        durationMs: Date.now() - startedAt,
        output: {
          classification: payload?.disaster_type || "General Emergency",
          summary: `Deterministic fallback assessment completed for ${agentName}.`,
          recommendations: [
            "Validate local access conditions before convoy movement.",
            "Confirm human approval before committing stock allocations.",
          ],
          priority: (payload?.severity ?? 5) >= 8 ? "CRITICAL" : "HIGH",
          confidenceNote: "RULE-BASED FALLBACK — Gemini API unavailable or unconfigured.",
        },
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
