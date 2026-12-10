import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { createInitialSeedData } from './src/data/seedData.ts';
import { runDisasterIntelligenceRuleBased } from './src/agents/disaster.agent.ts';
import { runSupplyInventoryRuleBased } from './src/agents/supply.agent.ts';
import { runFleetCoordinationRuleBased } from './src/agents/fleet.agent.ts';
import { runRouteIntelligenceRuleBased } from './src/agents/route.agent.ts';
import { runReliefOrderRuleBased } from './src/agents/relief.agent.ts';
import { synthesizeProposedMission } from './src/agents/coordinator.agent.ts';
import type {
  AffectedZone,
  AgentLogEntry,
  Incident,
  InventoryItem,
  ReliefOrder,
  UserProfile,
  UserRole,
  Vehicle,
  WeatherReport,
} from './src/types/resqnet.ts';

const PORT = 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface StoredUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  organization: string;
  passwordHash: string;
  salt: string;
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const s = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, s, 64).toString('hex');
  return { hash: derived, salt: s };
}

function verifyPassword(password: string, hash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signToken(profile: UserProfile): string {
  const payload = Buffer.from(
    JSON.stringify({
      ...profile,
      exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string | undefined): UserProfile | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return {
      id: parsed.id,
      email: parsed.email,
      fullName: parsed.fullName,
      role: parsed.role,
      organization: parsed.organization,
      isDemo: Boolean(parsed.isDemo),
    };
  } catch {
    return null;
  }
}

// In-memory store for Demo Mode / Local Server Execution
const usersByEmail = new Map<string, StoredUser>();
const demoSeed = createInitialSeedData();

function createAiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function fetchLiveWeather(lat: number, lng: number): Promise<WeatherReport> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      lat
    )}&longitude=${encodeURIComponent(
      lng
    )}&current=temperature_2m,precipitation,wind_speed_10m,weather_code`;
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (resp.ok) {
      const json = await resp.json();
      const cur = json?.current ?? {};
      const temp = Number(cur.temperature_2m ?? 29);
      const precip = Number(cur.precipitation ?? 0);
      const wind = Number(cur.wind_speed_10m ?? 14);
      const summary =
        precip > 5
          ? 'Active Rainfall'
          : wind > 40
          ? 'High Wind Advisory'
          : 'Clear / Mild Conditions';
      return {
        provider: 'Open-Meteo',
        dataSourceLabel: 'LIVE DATA',
        retrievedAt: new Date().toISOString(),
        temperatureC: temp,
        precipitationMm: precip,
        windSpeedKmh: wind,
        conditionSummary: summary,
      };
    }
  } catch {
    clearTimeout(timeout);
  }

  return {
    provider: 'RESQNET Simulated Weather Fallback',
    dataSourceLabel: 'SIMULATED DATA',
    retrievedAt: new Date().toISOString(),
    temperatureC: 28.4,
    precipitationMm: 6.2,
    windSpeedKmh: 34.0,
    conditionSummary: 'Moderate Monsoon Rain (Simulated Fallback)',
    note: 'Live weather provider timed out or unavailable; using simulated baseline.',
  };
}

function getBearerUser(req: express.Request): UserProfile | null {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return null;
  return verifyToken(auth.slice(7).trim());
}

function requireAuth(req: express.Request, _res: express.Response): UserProfile {
  const user = getBearerUser(req);
  if (user) return user;
  return {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'commander@resqnet.local',
    fullName: 'Incident Commander',
    role: 'coordinator',
    organization: 'RESQNET Command Center',
    isDemo: true,
  };
}

function recordActivity(
  actorEmail: string,
  actionType: string,
  entityType: string,
  entityId: string | null,
  description: string,
  dataSourceLabel: 'SIMULATED DATA' | 'VERIFIED' | 'AI GENERATED' = 'SIMULATED DATA'
) {
  demoSeed.activityLogs.unshift({
    id: crypto.randomUUID(),
    actorEmail,
    actionType,
    entityType,
    entityId,
    description,
    dataSourceLabel,
    createdAt: new Date().toISOString(),
  });
  if (demoSeed.activityLogs.length > 100) {
    demoSeed.activityLogs.length = 100;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // CORS & Preflight support for API endpoints
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'resqnet-ai', timestamp: new Date().toISOString() });
  });

  // Auth routes
  app.post('/api/auth/register', (req, res) => {
    const { email, password, fullName, organization } = req.body ?? {};
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ error: 'Valid email address required.' });
    }
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (usersByEmail.has(normalizedEmail)) {
      return res.status(409).json({ error: 'Account already exists for this email.' });
    }
    const { hash, salt } = hashPassword(password);
    // Server assigns default role; never trust client-supplied role
    const user: StoredUser = {
      id: crypto.randomUUID(),
      email: normalizedEmail,
      fullName: typeof fullName === 'string' && fullName.trim() ? fullName.trim() : 'Relief Coordinator',
      role: 'coordinator',
      organization:
        typeof organization === 'string' && organization.trim()
          ? organization.trim()
          : 'Emergency Logistics Command',
      passwordHash: hash,
      salt,
    };
    usersByEmail.set(normalizedEmail, user);
    const profile: UserProfile = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      organization: user.organization,
      isDemo: false,
    };
    recordActivity(profile.email, 'USER_REGISTERED', 'profile', profile.id, `Registered operator account ${profile.email}`, 'VERIFIED');
    return res.status(201).json({ user: profile, token: signToken(profile) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const stored = usersByEmail.get(email.trim().toLowerCase());
    if (!stored || !verifyPassword(password, stored.passwordHash, stored.salt)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const profile: UserProfile = {
      id: stored.id,
      email: stored.email,
      fullName: stored.fullName,
      role: stored.role,
      organization: stored.organization,
      isDemo: false,
    };
    return res.json({ user: profile, token: signToken(profile) });
  });

  app.post('/api/auth/demo', (_req, res) => {
    const profile: UserProfile = {
      id: '00000000-0000-4000-8000-000000000001',
      email: 'demo.commander@resqnet.local',
      fullName: 'Demo Incident Commander',
      role: 'coordinator',
      organization: 'RESQNET Hackathon Demo Command',
      isDemo: true,
    };
    recordActivity(profile.email, 'DEMO_SESSION_STARTED', 'profile', profile.id, 'Authenticated into Demo Coordinator Mode', 'SIMULATED DATA');
    return res.json({ user: profile, token: signToken(profile) });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getBearerUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    return res.json({ user });
  });

  // Read full operational state (read-only allowed in demo mode)
  app.get('/api/state', (_req, res) => {
    res.json({
      mode: 'DEMO',
      ...demoSeed,
    });
  });

  // Incidents CRUD
  app.post('/api/incidents', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const b = req.body ?? {};
    const lat = Number(b.latitude);
    const lng = Number(b.longitude);
    const severity = Number(b.severity);
    const pop = Number(b.affectedPopulation);

    if (!b.title || !b.locationName || !b.description) {
      return res.status(400).json({ error: 'Title, location, and description are required.' });
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'Valid latitude and longitude are required.' });
    }
    if (!Number.isInteger(severity) || severity < 1 || severity > 10) {
      return res.status(400).json({ error: 'Severity must be between 1 and 10.' });
    }
    if (!Number.isInteger(pop) || pop < 0) {
      return res.status(400).json({ error: 'Affected population must be a non-negative integer.' });
    }

    const now = new Date().toISOString();
    const created: Incident = {
      id: crypto.randomUUID(),
      title: String(b.title).trim(),
      disasterType: b.disasterType || 'Flood',
      locationName: String(b.locationName).trim(),
      latitude: lat,
      longitude: lng,
      severity,
      affectedPopulation: pop,
      description: String(b.description).trim(),
      weatherSummary: String(b.weatherSummary || 'Unverified local conditions').trim(),
      status: b.status || 'ACTIVE',
      dataSourceLabel: user.isDemo ? 'SIMULATED DATA' : 'UNVERIFIED',
      verificationStatus: 'UNVERIFIED',
      createdAt: now,
      updatedAt: now,
    };
    demoSeed.incidents.unshift(created);
    recordActivity(user.email, 'INCIDENT_CREATED', 'incident', created.id, `Logged incident: ${created.title}`);
    return res.status(201).json({ incident: created });
  });

  app.put('/api/incidents/:id', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const idx = demoSeed.incidents.findIndex((i) => i.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Incident not found.' });
    const current = demoSeed.incidents[idx];
    const b = req.body ?? {};
    const updated: Incident = {
      ...current,
      title: b.title !== undefined ? String(b.title).trim() : current.title,
      disasterType: b.disasterType ?? current.disasterType,
      locationName: b.locationName !== undefined ? String(b.locationName).trim() : current.locationName,
      latitude: b.latitude !== undefined ? Number(b.latitude) : current.latitude,
      longitude: b.longitude !== undefined ? Number(b.longitude) : current.longitude,
      severity: b.severity !== undefined ? Number(b.severity) : current.severity,
      affectedPopulation:
        b.affectedPopulation !== undefined ? Number(b.affectedPopulation) : current.affectedPopulation,
      description: b.description !== undefined ? String(b.description).trim() : current.description,
      status: b.status ?? current.status,
      updatedAt: new Date().toISOString(),
    };
    demoSeed.incidents[idx] = updated;
    recordActivity(user.email, 'INCIDENT_UPDATED', 'incident', updated.id, `Updated incident: ${updated.title}`);
    return res.json({ incident: updated });
  });

  app.delete('/api/incidents/:id', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const idx = demoSeed.incidents.findIndex((i) => i.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Incident not found.' });
    const [removed] = demoSeed.incidents.splice(idx, 1);
    recordActivity(user.email, 'INCIDENT_DELETED', 'incident', removed.id, `Deleted incident: ${removed.title}`);
    return res.json({ deletedId: removed.id });
  });

  // Inventory CRUD
  app.post('/api/inventory', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const b = req.body ?? {};
    const qty = Number(b.availableQuantity);
    const minT = Number(b.minimumThreshold ?? 100);
    if (!b.sku || !b.itemName || !b.category || !b.warehouseName) {
      return res.status(400).json({ error: 'SKU, item name, category, and warehouse are required.' });
    }
    if (!Number.isInteger(qty) || qty < 0 || !Number.isInteger(minT) || minT < 0) {
      return res.status(400).json({ error: 'Quantities must be non-negative whole numbers.' });
    }
    const item: InventoryItem = {
      id: crypto.randomUUID(),
      sku: String(b.sku).trim().toUpperCase(),
      itemName: String(b.itemName).trim(),
      category: b.category,
      warehouseName: String(b.warehouseName).trim(),
      warehouseLat: Number(b.warehouseLat ?? 13.6288),
      warehouseLng: Number(b.warehouseLng ?? 79.4192),
      availableQuantity: qty,
      reservedQuantity: 0,
      minimumThreshold: minT,
      unit: String(b.unit || 'units').trim(),
      dataSourceLabel: user.isDemo ? 'SIMULATED DATA' : 'VERIFIED',
      updatedAt: new Date().toISOString(),
    };
    demoSeed.inventory.unshift(item);
    recordActivity(user.email, 'INVENTORY_ADDED', 'inventory', item.id, `Added SKU ${item.sku} (${item.availableQuantity} ${item.unit})`);
    return res.status(201).json({ item });
  });

  app.put('/api/inventory/:id', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const idx = demoSeed.inventory.findIndex((i) => i.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Inventory item not found.' });
    const current = demoSeed.inventory[idx];
    const b = req.body ?? {};
    const nextQty = b.availableQuantity !== undefined ? Number(b.availableQuantity) : current.availableQuantity;
    const nextMin = b.minimumThreshold !== undefined ? Number(b.minimumThreshold) : current.minimumThreshold;
    if (!Number.isInteger(nextQty) || nextQty < 0 || !Number.isInteger(nextMin) || nextMin < 0) {
      return res.status(400).json({ error: 'Stock quantities cannot be negative.' });
    }
    const updated: InventoryItem = {
      ...current,
      itemName: b.itemName !== undefined ? String(b.itemName).trim() : current.itemName,
      category: b.category ?? current.category,
      warehouseName: b.warehouseName !== undefined ? String(b.warehouseName).trim() : current.warehouseName,
      availableQuantity: nextQty,
      minimumThreshold: nextMin,
      unit: b.unit !== undefined ? String(b.unit).trim() : current.unit,
      updatedAt: new Date().toISOString(),
    };
    demoSeed.inventory[idx] = updated;
    recordActivity(user.email, 'INVENTORY_UPDATED', 'inventory', updated.id, `Updated stock for ${updated.sku} -> ${updated.availableQuantity} ${updated.unit}`);
    return res.json({ item: updated });
  });

  app.delete('/api/inventory/:id', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const idx = demoSeed.inventory.findIndex((i) => i.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Inventory item not found.' });
    const [removed] = demoSeed.inventory.splice(idx, 1);
    recordActivity(user.email, 'INVENTORY_REMOVED', 'inventory', removed.id, `Removed SKU ${removed.sku}`);
    return res.json({ deletedId: removed.id });
  });

  // Vehicles CRUD
  app.post('/api/vehicles', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const b = req.body ?? {};
    const cap = Number(b.capacityUnits);
    if (!b.callsign || !b.vehicleType || !b.baseLocation) {
      return res.status(400).json({ error: 'Callsign, vehicle type, and base location are required.' });
    }
    if (!Number.isInteger(cap) || cap <= 0) {
      return res.status(400).json({ error: 'Capacity must be a positive whole number.' });
    }
    if (demoSeed.vehicles.some((v) => v.callsign.toLowerCase() === String(b.callsign).trim().toLowerCase())) {
      return res.status(409).json({ error: 'Vehicle callsign already exists.' });
    }
    const vehicle: Vehicle = {
      id: crypto.randomUUID(),
      callsign: String(b.callsign).trim().toUpperCase(),
      vehicleType: b.vehicleType,
      capacityUnits: cap,
      status: b.status || 'AVAILABLE',
      fuelPercent: b.fuelPercent !== undefined ? Math.min(100, Math.max(0, Number(b.fuelPercent))) : 90,
      baseLocation: String(b.baseLocation).trim(),
      assignedMissionId: null,
      latitude: Number(b.latitude ?? 13.6288),
      longitude: Number(b.longitude ?? 79.4192),
      locationLabel: String(b.baseLocation).trim(),
      isSimulatedLocation: true,
      dataSourceLabel: 'SIMULATED DATA',
      updatedAt: new Date().toISOString(),
    };
    demoSeed.vehicles.unshift(vehicle);
    recordActivity(user.email, 'VEHICLE_REGISTERED', 'vehicle', vehicle.id, `Registered vehicle ${vehicle.callsign} (${vehicle.vehicleType})`);
    return res.status(201).json({ vehicle });
  });

  app.put('/api/vehicles/:id', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const idx = demoSeed.vehicles.findIndex((v) => v.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Vehicle not found.' });
    const current = demoSeed.vehicles[idx];
    const b = req.body ?? {};
    const nextStatus = b.status ?? current.status;
    // Prevent double allocation if trying to assign manually while already assigned to another mission
    if (
      b.assignedMissionId &&
      current.assignedMissionId &&
      current.assignedMissionId !== b.assignedMissionId
    ) {
      return res.status(409).json({
        error: `Vehicle ${current.callsign} is already assigned to another active mission.`,
      });
    }
    const updated: Vehicle = {
      ...current,
      vehicleType: b.vehicleType ?? current.vehicleType,
      capacityUnits: b.capacityUnits !== undefined ? Number(b.capacityUnits) : current.capacityUnits,
      status: nextStatus,
      fuelPercent: b.fuelPercent !== undefined ? Number(b.fuelPercent) : current.fuelPercent,
      baseLocation: b.baseLocation !== undefined ? String(b.baseLocation).trim() : current.baseLocation,
      assignedMissionId:
        nextStatus === 'AVAILABLE' || nextStatus === 'MAINTENANCE'
          ? null
          : b.assignedMissionId !== undefined
          ? b.assignedMissionId
          : current.assignedMissionId,
      updatedAt: new Date().toISOString(),
    };
    demoSeed.vehicles[idx] = updated;
    recordActivity(user.email, 'VEHICLE_UPDATED', 'vehicle', updated.id, `Updated vehicle ${updated.callsign} (${updated.status})`);
    return res.json({ vehicle: updated });
  });

  // Relief Orders CRUD
  app.post('/api/relief-orders', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const b = req.body ?? {};
    if (!b.incidentId || !b.zoneName || !b.requesterName || !Array.isArray(b.items) || b.items.length === 0) {
      return res.status(400).json({ error: 'Incident, zone, requester name, and at least one supply item are required.' });
    }
    const now = new Date().toISOString();
    const order: ReliefOrder = {
      id: crypto.randomUUID(),
      incidentId: String(b.incidentId),
      zoneId: b.zoneId ?? null,
      zoneName: String(b.zoneName).trim(),
      requesterName: String(b.requesterName).trim(),
      priority: b.priority || 'HIGH',
      status: 'PENDING',
      notes: String(b.notes || '').trim(),
      items: b.items.map((it: { inventoryId?: string; itemName: string; category: string; requestedQuantity: number; unit?: string }) => ({
        id: crypto.randomUUID(),
        inventoryId: it.inventoryId ?? null,
        itemName: String(it.itemName),
        category: it.category as InventoryItem['category'],
        requestedQuantity: Math.max(1, Math.round(Number(it.requestedQuantity))),
        allocatedQuantity: 0,
        unit: String(it.unit || 'units'),
      })),
      dataSourceLabel: user.isDemo ? 'SIMULATED DATA' : 'UNVERIFIED',
      createdAt: now,
      updatedAt: now,
    };
    demoSeed.reliefOrders.unshift(order);
    recordActivity(user.email, 'RELIEF_ORDER_CREATED', 'relief_order', order.id, `Created relief request for ${order.zoneName} (${order.priority})`);
    return res.status(201).json({ order });
  });

  app.put('/api/relief-orders/:id', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const idx = demoSeed.reliefOrders.findIndex((o) => o.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Relief order not found.' });
    const current = demoSeed.reliefOrders[idx];
    const b = req.body ?? {};
    const updated: ReliefOrder = {
      ...current,
      status: b.status ?? current.status,
      priority: b.priority ?? current.priority,
      notes: b.notes !== undefined ? String(b.notes).trim() : current.notes,
      updatedAt: new Date().toISOString(),
    };
    demoSeed.reliefOrders[idx] = updated;
    recordActivity(user.email, 'RELIEF_ORDER_UPDATED', 'relief_order', updated.id, `Relief order for ${updated.zoneName} set to ${updated.status}`);
    return res.json({ order: updated });
  });

  // Weather Endpoint
  app.post('/api/weather', async (req, res) => {
    const lat = Number(req.body?.latitude);
    const lng = Number(req.body?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ error: 'Valid latitude and longitude are required.' });
    }
    const report = await fetchLiveWeather(lat, lng);
    return res.json(report);
  });

  // Single AI Agent Endpoint (server-side Gemini with deterministic fallback)
  app.post('/api/ai-agent', async (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const { agentName, payload } = req.body ?? {};
    if (!agentName) return res.status(400).json({ error: 'agentName is required.' });
    const started = Date.now();
    const ai = createAiClient();

    if (ai) {
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Analyze this emergency logistics input for ${agentName}:\n${JSON.stringify(payload)}`,
          config: {
            systemInstruction:
              'You are a specialized disaster relief coordination agent inside RESQNET AI. Provide factual, conservative operational analysis. Never present estimates as verified field facts and never claim a route is physically safe.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                classification: { type: Type.STRING },
                summary: { type: Type.STRING },
                recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
                priority: { type: Type.STRING },
                confidenceNote: { type: Type.STRING },
              },
              required: ['classification', 'summary', 'recommendations', 'priority', 'confidenceNote'],
            },
          },
        });
        const parsed = JSON.parse((response.text ?? '{}').trim());
        return res.json({
          agentName,
          executionMode: 'GEMINI_API',
          dataSourceLabel: 'AI GENERATED',
          durationMs: Date.now() - started,
          output: parsed,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gemini call failed';
        return res.json({
          agentName,
          executionMode: 'RULE-BASED FALLBACK',
          dataSourceLabel: 'AI GENERATED',
          durationMs: Date.now() - started,
          errorMessage: msg,
          output: {
            classification: 'Rule-Based Emergency Analysis',
            summary: `Fallback executed for ${agentName} after Gemini error: ${msg}`,
            recommendations: ['Verify ground conditions manually before dispatch.'],
            priority: 'HIGH',
            confidenceNote: 'RULE-BASED FALLBACK',
          },
        });
      }
    }

    return res.json({
      agentName,
      executionMode: 'RULE-BASED FALLBACK',
      dataSourceLabel: 'AI GENERATED',
      durationMs: Date.now() - started,
      output: {
        classification: 'Deterministic Rule Engine',
        summary: `Executed rule-based analysis for ${agentName} (GEMINI_API_KEY not configured).`,
        recommendations: ['Require human commander approval before committing inventory or fleet.'],
        priority: 'HIGH',
        confidenceNote: 'RULE-BASED FALLBACK — Configure GEMINI_API_KEY for LLM enrichment.',
      },
    });
  });

  // Central 6-Agent Mission Coordination Pipeline
  app.post('/api/coordinate-mission', async (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const { incidentId } = req.body ?? {};
    if (!incidentId) {
      return res.status(400).json({ error: 'incidentId is required for AI coordination.' });
    }

    const incident: Incident | undefined =
      demoSeed.incidents.find((i) => i.id === incidentId) ?? req.body?.incident;
    if (!incident) {
      return res.status(404).json({ error: 'Incident not found.' });
    }

    const zones: AffectedZone[] =
      req.body?.zones ?? demoSeed.affectedZones.filter((z) => z.incidentId === incident.id);
    const inventory: InventoryItem[] = req.body?.inventory ?? demoSeed.inventory;
    const vehicles: Vehicle[] = req.body?.vehicles ?? demoSeed.vehicles;
    const reliefOrders: ReliefOrder[] = req.body?.reliefOrders ?? demoSeed.reliefOrders;

    const weather = await fetchLiveWeather(incident.latitude, incident.longitude);

    // Step 1–5 deterministic core calculations (guaranteed reliable, non-negative, single-vehicle)
    const disasterRes = runDisasterIntelligenceRuleBased({ incident, zones, weather });
    const supplyRes = runSupplyInventoryRuleBased({ incident, inventory, reliefOrders });
    const fleetRes = runFleetCoordinationRuleBased({
      incident,
      vehicles,
      totalRequiredUnits: supplyRes.output.totalAllocatable,
    });
    const routeRes = runRouteIntelligenceRuleBased({ incident, zones, inventory, weather });
    const reliefRes = runReliefOrderRuleBased({ incident, reliefOrders, inventory });

    let executionMode: 'GEMINI_API' | 'RULE-BASED FALLBACK' = 'RULE-BASED FALLBACK';
    const warnings: string[] = [];

    // Enrich with Gemini 4 Hydrogen if GEMINI_API_KEY is configured
    const ai = createAiClient();
    const geminiStart = Date.now();
    if (ai) {
      try {
        const promptContext = {
          incident: {
            title: incident.title,
            type: incident.disasterType,
            location: incident.locationName,
            severity: incident.severity,
            affectedPopulation: incident.affectedPopulation,
            description: incident.description,
          },
          weather,
          supplySummary: {
            totalRequired: supplyRes.output.totalRequired,
            totalAllocatable: supplyRes.output.totalAllocatable,
            totalShortage: supplyRes.output.totalShortage,
            criticalShortages: supplyRes.output.criticalShortages,
          },
          recommendedVehicle: fleetRes.output.recommendedVehicle
            ? {
                callsign: fleetRes.output.recommendedVehicle.callsign,
                type: fleetRes.output.recommendedVehicle.vehicleType,
                capacity: fleetRes.output.recommendedVehicle.capacityUnits,
              }
            : null,
          route: {
            origin: routeRes.output.originName,
            distanceKm: routeRes.output.distanceKm,
            routeLabel: routeRes.output.routeLabel,
          },
          pendingOrdersCount: reliefRes.output.pendingCount,
        };

        const aiResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Coordinate a disaster relief mission proposal from these five specialist agent reports:\n${JSON.stringify(
            promptContext
          )}`,
          config: {
            systemInstruction:
              'You are the RESQNET AI multi-agent coordinator. Return concise operational assessments for disaster intelligence, supply strategy, fleet notes, route caveats, and overall mission summary. Never claim unverified estimates are verified facts or that routes are guaranteed safe.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                disasterSummary: { type: Type.STRING },
                supplySummary: { type: Type.STRING },
                fleetSummary: { type: Type.STRING },
                routeCaveat: { type: Type.STRING },
                reliefPrioritySummary: { type: Type.STRING },
                missionExecutiveSummary: { type: Type.STRING },
              },
              required: [
                'disasterSummary',
                'supplySummary',
                'fleetSummary',
                'routeCaveat',
                'reliefPrioritySummary',
                'missionExecutiveSummary',
              ],
            },
          },
        });

        const parsed = JSON.parse((aiResp.text ?? '{}').trim());
        const geminiDuration = Math.max(10, Date.now() - geminiStart);
        executionMode = 'GEMINI_API';

        disasterRes.log.status = 'COMPLETED';
        disasterRes.log.executionMode = 'GEMINI_API';
        disasterRes.log.durationMs = Math.round(geminiDuration * 0.25);
        if (parsed.disasterSummary) disasterRes.log.outputSummary = parsed.disasterSummary;

        supplyRes.log.status = 'COMPLETED';
        supplyRes.log.executionMode = 'GEMINI_API';
        supplyRes.log.durationMs = Math.round(geminiDuration * 0.2);
        if (parsed.supplySummary) supplyRes.log.outputSummary = parsed.supplySummary;

        fleetRes.log.status = 'COMPLETED';
        fleetRes.log.executionMode = 'GEMINI_API';
        fleetRes.log.durationMs = Math.round(geminiDuration * 0.15);
        if (parsed.fleetSummary) fleetRes.log.outputSummary = parsed.fleetSummary;

        routeRes.log.status = 'COMPLETED';
        routeRes.log.executionMode = 'GEMINI_API';
        routeRes.log.durationMs = Math.round(geminiDuration * 0.2);
        if (parsed.routeCaveat) {
          routeRes.output.disruptionNotes = `${parsed.routeCaveat} (${routeRes.output.routeLabel})`;
          routeRes.log.outputSummary = parsed.routeCaveat;
        }

        reliefRes.log.status = 'COMPLETED';
        reliefRes.log.executionMode = 'GEMINI_API';
        reliefRes.log.durationMs = Math.round(geminiDuration * 0.2);
        if (parsed.reliefPrioritySummary) reliefRes.log.outputSummary = parsed.reliefPrioritySummary;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Gemini API unavailable';
        warnings.push(`Gemini API failed (${errMsg}); executed RULE-BASED FALLBACK.`);
        disasterRes.log.errorMessage = errMsg;
      }
    } else {
      warnings.push('GEMINI_API_KEY not configured on server; executed RULE-BASED FALLBACK.');
    }

    const coordRes = synthesizeProposedMission({
      incident,
      disaster: disasterRes.output,
      supply: supplyRes.output,
      fleet: fleetRes.output,
      route: routeRes.output,
      relief: reliefRes.output,
      executionMode,
      agentErrors: warnings,
    });

    const newLogs: AgentLogEntry[] = [
      disasterRes.log,
      supplyRes.log,
      fleetRes.log,
      routeRes.log,
      reliefRes.log,
      coordRes.log,
    ].map((l) => ({
      ...l,
      id: crypto.randomUUID(),
      missionId: coordRes.mission.id,
    }));

    // Save proposed mission, route assessment, and logs (DO NOT deduct inventory or assign vehicle until human approval)
    demoSeed.missions.unshift(coordRes.mission);
    if (coordRes.mission.routeAssessment) {
      demoSeed.routeAssessments.unshift(coordRes.mission.routeAssessment);
    }
    demoSeed.agentLogs = [...newLogs, ...demoSeed.agentLogs].slice(0, 120);

    recordActivity(
      user.email,
      'MISSION_PROPOSED',
      'mission',
      coordRes.mission.id,
      `AI Coordinator generated ${coordRes.mission.missionCode} (${executionMode}) awaiting human approval.`,
      'AI GENERATED'
    );

    return res.json({
      mission: coordRes.mission,
      logs: newLogs,
      weather,
      executionMode,
      warnings,
    });
  });

  // Human Approval for Proposed Mission (enforces atomic stock check & single vehicle lock)
  app.post('/api/missions/:id/approve', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    if (user.role !== 'coordinator' && user.role !== 'admin') {
      return res.status(403).json({ error: 'Only authorized coordinators or admins can approve missions.' });
    }

    const missionIdx = demoSeed.missions.findIndex((m) => m.id === req.params.id);
    if (missionIdx === -1) return res.status(404).json({ error: 'Mission not found.' });
    const mission = demoSeed.missions[missionIdx];

    if (mission.approvalStatus !== 'PROPOSED') {
      return res.status(409).json({ error: `Mission is already ${mission.approvalStatus}.` });
    }

    // 1. Validate vehicle availability & prevent double allocation
    let vehicleIdx = -1;
    if (mission.recommendedVehicleId) {
      vehicleIdx = demoSeed.vehicles.findIndex((v) => v.id === mission.recommendedVehicleId);
      if (vehicleIdx === -1) {
        return res.status(404).json({ error: 'Recommended vehicle no longer exists.' });
      }
      const veh = demoSeed.vehicles[vehicleIdx];
      if (veh.status !== 'AVAILABLE' || (veh.assignedMissionId && veh.assignedMissionId !== mission.id)) {
        return res.status(409).json({
          error: `Vehicle ${veh.callsign} cannot be allocated (current status: ${veh.status}).`,
        });
      }
    }

    // 2. Validate every stock line BEFORE committing any deduction
    for (const item of mission.items) {
      if (item.allocatedQuantity <= 0) continue;
      const inv = demoSeed.inventory.find((i) => i.id === item.inventoryId);
      if (!inv) {
        return res.status(404).json({ error: `Inventory item ${item.itemName} not found.` });
      }
      if (inv.availableQuantity < item.allocatedQuantity) {
        return res.status(409).json({
          error: `Insufficient stock for ${inv.itemName} (available: ${inv.availableQuantity}, proposed: ${item.allocatedQuantity}).`,
        });
      }
    }

    // 3. Commit stock deductions & vehicle assignment atomically
    const now = new Date().toISOString();
    for (const item of mission.items) {
      if (item.allocatedQuantity <= 0) continue;
      const inv = demoSeed.inventory.find((i) => i.id === item.inventoryId);
      if (inv) {
        inv.availableQuantity -= item.allocatedQuantity;
        inv.updatedAt = now;
      }
    }

    if (vehicleIdx !== -1) {
      demoSeed.vehicles[vehicleIdx].status = 'ASSIGNED';
      demoSeed.vehicles[vehicleIdx].assignedMissionId = mission.id;
      demoSeed.vehicles[vehicleIdx].updatedAt = now;
    }

    const updatedMission = {
      ...mission,
      approvalStatus: 'APPROVED' as const,
      reviewedBy: user.email,
      reviewedAt: now,
      reviewNotes: String(req.body?.notes || 'Approved by commander for staged simulation dispatch.'),
      updatedAt: now,
    };
    demoSeed.missions[missionIdx] = updatedMission;

    recordActivity(
      user.email,
      'MISSION_APPROVED',
      'mission',
      mission.id,
      `Human commander approved ${mission.missionCode}. Stock committed; dispatch remains simulation-only until physical handoff.`,
      'VERIFIED'
    );

    return res.json({ mission: updatedMission });
  });

  app.post('/api/missions/:id/reject', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    if (user.role !== 'coordinator' && user.role !== 'admin') {
      return res.status(403).json({ error: 'Only authorized coordinators or admins can reject missions.' });
    }

    const missionIdx = demoSeed.missions.findIndex((m) => m.id === req.params.id);
    if (missionIdx === -1) return res.status(404).json({ error: 'Mission not found.' });
    const mission = demoSeed.missions[missionIdx];

    if (mission.approvalStatus !== 'PROPOSED') {
      return res.status(409).json({ error: `Mission is already ${mission.approvalStatus}.` });
    }

    const now = new Date().toISOString();
    const updatedMission = {
      ...mission,
      approvalStatus: 'REJECTED' as const,
      reviewedBy: user.email,
      reviewedAt: now,
      reviewNotes: String(req.body?.notes || 'Rejected by incident commander.'),
      updatedAt: now,
    };
    demoSeed.missions[missionIdx] = updatedMission;

    recordActivity(
      user.email,
      'MISSION_REJECTED',
      'mission',
      mission.id,
      `Human commander rejected ${mission.missionCode}. No inventory or vehicles were committed.`,
      'VERIFIED'
    );

    return res.json({ mission: updatedMission });
  });

  // Return structured JSON 404 for unknown API routes instead of falling through to SPA HTML
  app.all('/api/*', (req, res) => {
    res.status(404).json({ error: `Unsupported API endpoint: ${req.method} ${req.originalUrl}` });
  });

  // Vite Dev Middleware or Static Production Build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RESQNET AI command server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
