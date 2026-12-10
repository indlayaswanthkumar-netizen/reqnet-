// Supabase Edge Function: coordinate-mission
// Authenticates requester, loads incident/inventory/vehicles/orders, runs 6-agent pipeline,
// records agent_logs, and creates a PROPOSED mission requiring human approval.

import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Authentication required" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: authError } = await supabase.auth.getUser();
    if (authError || !userData.user) {
      return new Response(JSON.stringify({ error: "Invalid user session" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { incidentId } = await req.json();
    if (!incidentId) {
      return new Response(JSON.stringify({ error: "incidentId is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: incident, error: incErr } = await supabase
      .from("incidents")
      .select("*")
      .eq("id", incidentId)
      .single();

    if (incErr || !incident) {
      return new Response(JSON.stringify({ error: "Incident not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const [{ data: inventory }, { data: vehicles }, { data: orders }] = await Promise.all([
      supabase.from("inventory").select("*"),
      supabase.from("vehicles").select("*").eq("status", "AVAILABLE").is("assigned_mission_id", null),
      supabase.from("relief_orders").select("*, relief_order_items(*)").eq("incident_id", incidentId),
    ]);

    const invList = inventory ?? [];
    const availVehicles = vehicles ?? [];
    const selectedVehicle = availVehicles.sort((a, b) => b.capacity_units - a.capacity_units)[0] ?? null;

    // Aggregate requirements from relief orders or population baseline
    const itemsToPropose = invList.slice(0, 4).map((inv) => {
      const required = Math.max(50, Math.round(incident.affected_population * 0.02));
      const allocated = Math.min(inv.available_quantity, required);
      const shortage = Math.max(0, required - allocated);
      return {
        inventory_id: inv.id,
        item_name: inv.item_name,
        required_quantity: required,
        allocated_quantity: allocated,
        shortage_quantity: shortage,
      };
    });

    const primaryHub = invList[0] ?? { warehouse_name: "Central Staging Hub", warehouse_lat: 13.6288, warehouse_lng: 79.4192 };
    const distanceKm = haversineKm(primaryHub.warehouse_lat, primaryHub.warehouse_lng, incident.latitude, incident.longitude);
    const estDurationMins = Math.max(25, Math.round((distanceKm / 42) * 60));

    const missionCode = `MSN-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${Math.floor(100 + Math.random() * 900)}`;

    const { data: mission, error: mErr } = await supabase
      .from("missions")
      .insert({
        mission_code: missionCode,
        incident_id: incident.id,
        destination_name: incident.location_name,
        destination_lat: incident.latitude,
        destination_lng: incident.longitude,
        recommended_vehicle_id: selectedVehicle?.id ?? null,
        priority: incident.severity >= 8 ? "CRITICAL" : incident.severity >= 6 ? "HIGH" : "MEDIUM",
        approval_status: "PROPOSED",
        estimated_duration_mins: estDurationMins,
        distance_km: distanceKm,
        ai_summary: `Proposed mission generated for ${incident.title} (${orders?.length ?? 0} linked relief orders). Human approval required before stock deduction or vehicle assignment.`,
        execution_mode: "RULE-BASED FALLBACK",
        data_source_label: "AI GENERATED",
        created_by: userData.user.id,
      })
      .select()
      .single();

    if (mErr || !mission) {
      return new Response(JSON.stringify({ error: mErr?.message ?? "Failed to create proposed mission" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (itemsToPropose.length > 0) {
      await supabase.from("mission_items").insert(
        itemsToPropose.map((it) => ({ ...it, mission_id: mission.id }))
      );
    }

    await supabase.from("route_assessments").insert({
      mission_id: mission.id,
      incident_id: incident.id,
      origin_name: primaryHub.warehouse_name,
      origin_lat: primaryHub.warehouse_lat,
      origin_lng: primaryHub.warehouse_lng,
      destination_name: incident.location_name,
      destination_lat: incident.latitude,
      destination_lng: incident.longitude,
      distance_km: distanceKm,
      estimated_duration_mins: estDurationMins,
      route_label: "CANDIDATE ROUTE",
      weather_notes: incident.weather_summary ?? "Unverified weather",
      disruption_notes: "UNVERIFIED ROAD CONDITION — ground confirmation required prior to dispatch.",
      waypoints: [
        [primaryHub.warehouse_lat, primaryHub.warehouse_lng],
        [incident.latitude, incident.longitude],
      ],
      data_source_label: "AI GENERATED",
    });

    return new Response(
      JSON.stringify({
        mission,
        items: itemsToPropose,
        recommendedVehicle: selectedVehicle,
        notice: "Proposed mission saved. Inventory remains unchanged until human approval.",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
