export const ZSCALER_CLOUDS = [
  'zscaler.net',
  'zscalertwo.net',
  'zscalerthree.net',
  'zscloud.net',
  'zscalerone.net',
] as const;

export type ZscalerCloud = (typeof ZSCALER_CLOUDS)[number];

export interface PopEntry {
  continent: string;
  country: string;
  city: string;
  cidrs: string[];
  latitude?: string;
  longitude?: string;
}

export interface AntiLoopRoute {
  destinationCidr: string;
  nextHopType: 'NatGateway';
  nextHop: string;
  purpose: string;
}

export interface PopLookupResult {
  cloud: ZscalerCloud;
  source: 'live-api' | 'offline-fallback';
  fetchedAt: string;
  filters: {
    country?: string;
    city?: string;
  };
  totalCitiesInCloud: number;
  matchedCities: number;
  matchedCidrs: number;
  recommendedHubPrefixes: string[];
  entries: PopEntry[];
  aliyunAntiLoopRoutes: AntiLoopRoute[];
  notes: string[];
}

interface CacheBucket {
  expiresAt: number;
  entries: PopEntry[];
  hubPrefixes: string[];
  fetchedAt: string;
}

const CACHE_TTL_MS = 1000 * 60 * 30;
const cache = new Map<string, CacheBucket>();

const FALLBACK_HUBS: string[] = [
  '165.225.0.0/16',
  '147.161.192.0/22',
  '185.46.212.0/22',
  '136.226.0.0/16',
];

const FALLBACK_ENTRIES: PopEntry[] = [
  {
    continent: 'Asia',
    country: 'China',
    city: 'Shanghai',
    cidrs: ['165.225.0.0/16'],
  },
  {
    continent: 'Asia',
    country: 'Hong Kong',
    city: 'Hong Kong',
    cidrs: ['147.161.192.0/22'],
  },
  {
    continent: 'Asia',
    country: 'Singapore',
    city: 'Singapore',
    cidrs: ['185.46.212.0/22'],
  },
  {
    continent: 'North America',
    country: 'United States',
    city: 'San Jose',
    cidrs: ['136.226.0.0/16'],
  },
];

function parseCenrJson(raw: unknown): PopEntry[] {
  if (!raw || typeof raw !== 'object') return [];
  const root = raw as Record<string, unknown>;
  const entries: PopEntry[] = [];

  for (const [, continentObj] of Object.entries(root)) {
    if (!continentObj || typeof continentObj !== 'object') continue;
    for (const [continentKey, countriesObj] of Object.entries(continentObj as Record<string, unknown>)) {
      const continent = continentKey.replace(/^continent\s*:\s*/i, '').trim();
      if (!countriesObj || typeof countriesObj !== 'object') continue;
      for (const [countryKey, citiesObj] of Object.entries(countriesObj as Record<string, unknown>)) {
        const country = countryKey.replace(/^country\s*:\s*/i, '').trim();
        if (!citiesObj || typeof citiesObj !== 'object') continue;
        for (const [cityKey, list] of Object.entries(citiesObj as Record<string, unknown>)) {
          const city = cityKey.replace(/^city\s*:\s*/i, '').trim();
          if (!Array.isArray(list)) continue;
          const cidrSet = new Set<string>();
          let lat: string | undefined;
          let lon: string | undefined;
          for (const item of list) {
            if (!item || typeof item !== 'object') continue;
            const rec = item as Record<string, unknown>;
            if (typeof rec.range === 'string' && rec.range.includes('/')) {
              cidrSet.add(rec.range.trim());
            }
            if (!lat && typeof rec.latitude === 'string') lat = rec.latitude;
            if (!lon && typeof rec.longitude === 'string') lon = rec.longitude;
          }
          if (cidrSet.size > 0) {
            entries.push({
              continent,
              country,
              city,
              cidrs: Array.from(cidrSet).sort(),
              latitude: lat,
              longitude: lon,
            });
          }
        }
      }
    }
  }
  return entries;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 10000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${url}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupZscalerPops(options: {
  cloud?: ZscalerCloud;
  country?: string;
  city?: string;
  natGatewayPlaceholder?: string;
  limit?: number;
}): Promise<PopLookupResult> {
  const cloud: ZscalerCloud = options.cloud ?? 'zscalerthree.net';
  const countryFilter = options.country?.trim().toLowerCase();
  const cityFilter = options.city?.trim().toLowerCase();
  const natPlaceholder = options.natGatewayPlaceholder?.trim() || '<NAT_GATEWAY_ID>';
  const limit = Math.max(1, Math.min(options.limit ?? 25, 200));

  let source: 'live-api' | 'offline-fallback' = 'live-api';
  let entries: PopEntry[] = [];
  let hubPrefixes: string[] = [];
  let fetchedAt = new Date().toISOString();
  const notes: string[] = [];

  const cached = cache.get(cloud);
  if (cached && cached.expiresAt > Date.now()) {
    entries = cached.entries;
    hubPrefixes = cached.hubPrefixes;
    fetchedAt = cached.fetchedAt;
    notes.push('Served from in-memory cache (TTL 30m).');
  } else {
    try {
      const cenrUrl = `https://api.config.zscaler.com/${cloud}/cenr/json`;
      const hubsUrl = `https://api.config.zscaler.com/${cloud}/hubs/cidr/json/recommended`;
      const [cenrData, hubsData] = await Promise.all([
        fetchJsonWithTimeout(cenrUrl),
        fetchJsonWithTimeout(hubsUrl),
      ]);
      entries = parseCenrJson(cenrData);
      if (hubsData && typeof hubsData === 'object' && Array.isArray((hubsData as { hubPrefixes?: unknown }).hubPrefixes)) {
        hubPrefixes = ((hubsData as { hubPrefixes: unknown[] }).hubPrefixes)
          .filter((v): v is string => typeof v === 'string' && v.includes('/'));
      }
      if (entries.length === 0) {
        throw new Error('Parsed 0 POP entries from CENR response');
      }
      cache.set(cloud, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        entries,
        hubPrefixes,
        fetchedAt,
      });
      notes.push(`Fetched live data from https://api.config.zscaler.com/${cloud}/cenr/json and /hubs/cidr/json/recommended.`);
    } catch (err) {
      source = 'offline-fallback';
      entries = FALLBACK_ENTRIES;
      hubPrefixes = FALLBACK_HUBS;
      const msg = err instanceof Error ? err.message : String(err);
      notes.push(`Live API unavailable (${msg}); returned offline representative prefixes. Re-run with outbound HTTPS access for exact current CIDRs.`);
    }
  }

  const filtered = entries.filter((e) => {
    const matchCountry = !countryFilter || e.country.toLowerCase().includes(countryFilter) || e.continent.toLowerCase().includes(countryFilter);
    const matchCity = !cityFilter || e.city.toLowerCase().includes(cityFilter);
    return matchCountry && matchCity;
  });

  const matchedCidrs = filtered.reduce((acc, e) => acc + e.cidrs.length, 0);
  const sliced = filtered.slice(0, limit);

  const routePrefixSet = new Set<string>();
  if (countryFilter || cityFilter) {
    for (const e of filtered.slice(0, 12)) {
      for (const c of e.cidrs) {
        routePrefixSet.add(c);
        if (routePrefixSet.size >= 16) break;
      }
      if (routePrefixSet.size >= 16) break;
    }
  } else {
    for (const h of hubPrefixes.slice(0, 12)) {
      routePrefixSet.add(h);
    }
  }

  const aliyunAntiLoopRoutes: AntiLoopRoute[] = Array.from(routePrefixSet).map((cidr) => ({
    destinationCidr: cidr,
    nextHopType: 'NatGateway',
    nextHop: natPlaceholder,
    purpose: 'Prevent BC-to-ZIA outer tunnel traffic from looping back into Branch Connector Service ENI',
  }));

  notes.push('Configure these anti-loop routes in the Connector VPC custom route table bound to the TR dedicated VSwitches.');

  return {
    cloud,
    source,
    fetchedAt,
    filters: {
      ...(options.country ? { country: options.country } : {}),
      ...(options.city ? { city: options.city } : {}),
    },
    totalCitiesInCloud: entries.length,
    matchedCities: filtered.length,
    matchedCidrs,
    recommendedHubPrefixes: hubPrefixes.slice(0, 30),
    entries: sliced,
    aliyunAntiLoopRoutes,
    notes,
  };
}
