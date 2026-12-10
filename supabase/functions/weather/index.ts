// Supabase Edge Function: weather
// Fetches live weather from Open-Meteo with strict timeout and explicit simulated fallback.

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
    const { latitude, longitude } = await req.json();
    const lat = Number(latitude);
    const lng = Number(longitude);

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return new Response(JSON.stringify({ error: "Valid latitude and longitude required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);

    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,precipitation,wind_speed_10m,weather_code`;
      const resp = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);

      if (resp.ok) {
        const data = await resp.json();
        return new Response(
          JSON.stringify({
            provider: "Open-Meteo",
            dataSourceLabel: "LIVE DATA",
            retrievedAt: new Date().toISOString(),
            current: data.current,
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    } catch {
      clearTimeout(timer);
    }

    return new Response(
      JSON.stringify({
        provider: "RESQNET Weather Fallback",
        dataSourceLabel: "SIMULATED DATA",
        retrievedAt: new Date().toISOString(),
        current: {
          temperature_2m: 28.4,
          precipitation: 6.2,
          wind_speed_10m: 34.0,
          weather_code: 63,
        },
        note: "Live weather provider unreachable or timed out; displaying simulated baseline.",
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
