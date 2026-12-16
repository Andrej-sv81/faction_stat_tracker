export interface TokenPair {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  email: string;
}

export interface World {
  id: string;
  name: string;
  description: string | null;
}

export interface Faction {
  id: string;
  version: number;
  name: string;
  alignment: string | null;
  power: number;
  wealth: number;
  manpower: number;
  influence: number;
  territory: number;
  imageUrl: string | null;
  description: string | null;
}

export interface FactionCreateRequest {
  name: string;
  alignment: string;
  power: number;
  wealth: number;
  manpower: number;
  influence: number;
  territory: number;
  description: string;
  imageUrl: string;
}

export interface FactionUpdateRequest extends FactionCreateRequest {
  version: number;
}

export interface WorldEvent {
  id: string;
  version: number;
  title: string;
  type: string;
  category: string | null;
  targetFactionId: string | null;
  secondTargetFactionId: string | null;
  severity: number;
  powerDelta: number;
  wealthDelta: number;
  manpowerDelta: number;
  influenceDelta: number;
  territoryDelta: number;
  details: string | null;
  occurredAt: string;
}

export interface SimulationLog {
  id: string;
  message: string;
  createdAt: string;
}

export interface WorldSnapshot {
  world: World;
  factions: Faction[];
  events: WorldEvent[];
  logs: SimulationLog[];
}

export interface SimulationStatus {
  running: boolean;
  intervalMinutes: number;
  severity: number;
  lastError: string | null;
}

export interface EventTriggerRequest {
  category: string;
  targetFactionId: string | null;
  secondTargetFactionId: string | null;
  severity: number;
}

interface CsrfResponse {
  headerName: string;
  token: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080').replace(
  /\/$/,
  '',
);

async function csrfHeader(): Promise<[string, string]> {
  const response = await fetch(`${apiBaseUrl}/api/auth/csrf`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new ApiError('Could not establish a secure connection to the server.', response.status);
  }
  const csrf = (await response.json()) as CsrfResponse;
  return [csrf.headerName, csrf.token];
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string;
  } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers = new Headers({ Accept: 'application/json' });
  const isMultipart = options.body instanceof FormData;
  if (options.body !== undefined && !isMultipart) {
    headers.set('Content-Type', 'application/json');
  }
  if (options.token) {
    headers.set('Authorization', `Bearer ${options.token}`);
  }

  const publicAuthEndpoint =
    path === '/api/auth/login' || path === '/api/auth/register';
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !publicAuthEndpoint) {
    const [csrfName, csrfToken] = await csrfHeader();
    headers.set(csrfName, csrfToken);
  }

  const response = await fetch(`${apiBaseUrl}${path}`, {
    method,
    headers,
    credentials: 'include',
    body:
      options.body === undefined
        ? undefined
        : options.body instanceof FormData
          ? options.body
          : JSON.stringify(options.body),
  });

  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    let code: string | undefined;
    try {
      const body = (await response.json()) as { error?: string; code?: string };
      if (body.error) message = body.error;
      code = body.code;
    } catch {
      // Some server errors have no JSON body.
    }
    throw new ApiError(message, response.status, code);
  }

  if ([202, 204].includes(response.status)) return undefined as T;
  return (await response.json()) as T;
}

async function requestFactionImage(path: string, token: string): Promise<Blob> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    headers: {
      Accept: 'image/webp',
      Authorization: `Bearer ${token}`,
    },
    credentials: 'include',
  });
  if (!response.ok) {
    let message = `Could not load faction image (${response.status}).`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Some server errors have no JSON body.
    }
    throw new ApiError(message, response.status);
  }
  return response.blob();
}

export const api = {
  login: (email: string, password: string) =>
    request<TokenPair>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    }),
  register: (email: string, password: string) =>
    request<void>('/api/auth/register', {
      method: 'POST',
      body: { email, password },
    }),
  requestEmailVerification: (email: string) =>
    request<void>('/api/auth/email-verification/request', {
      method: 'POST',
      body: { email },
    }),
  verifyEmail: (token: string) =>
    request<void>('/api/auth/email-verification/confirm', {
      method: 'POST',
      body: { token },
    }),
  refresh: () =>
    request<TokenPair>('/api/auth/refresh', {
      method: 'POST',
    }),
  logout: (token: string) =>
    request<void>('/api/auth/logout', {
      method: 'POST',
      token,
    }),
  deleteAccount: (token: string) =>
    request<void>('/api/auth/account', {
      method: 'DELETE',
      token,
    }),
  requestPasswordReset: (email: string) =>
    request<void>('/api/auth/password-reset/request', {
      method: 'POST',
      body: { email },
    }),
  confirmPasswordReset: (token: string, newPassword: string) =>
    request<void>('/api/auth/password-reset/confirm', {
      method: 'POST',
      body: { token, newPassword },
    }),
  listWorlds: (token: string) => request<World[]>('/api/worlds', { token }),
  getWorld: (worldId: string, token: string) =>
    request<WorldSnapshot>(`/api/worlds/${encodeURIComponent(worldId)}`, { token }),
  createWorld: (name: string, description: string, token: string) =>
    request<World>('/api/worlds', {
      method: 'POST',
      body: { name, description },
      token,
    }),
  updateWorld: (worldId: string, name: string, description: string, token: string) =>
    request<World>(`/api/worlds/${encodeURIComponent(worldId)}`, {
      method: 'PUT',
      body: { name, description },
      token,
    }),
  deleteWorld: (worldId: string, token: string) =>
    request<void>(`/api/worlds/${encodeURIComponent(worldId)}`, {
      method: 'DELETE',
      token,
    }),
  deleteFaction: (worldId: string, factionId: string, token: string) =>
    request<void>(
      `/api/worlds/${encodeURIComponent(worldId)}/factions/${encodeURIComponent(factionId)}`,
      { method: 'DELETE', token },
    ),
  createFaction: (worldId: string, faction: FactionCreateRequest, token: string) =>
    request<Faction>(`/api/worlds/${encodeURIComponent(worldId)}/factions`, {
      method: 'POST',
      body: faction,
      token,
    }),
  createFactionWithImage: (
    worldId: string,
    faction: FactionCreateRequest,
    image: Blob,
    token: string,
  ) => {
    const body = new FormData();
    body.append('faction', new Blob([JSON.stringify(faction)], { type: 'application/json' }));
    body.append('image', image, 'faction-crest.webp');
    return request<Faction>(`/api/worlds/${encodeURIComponent(worldId)}/factions/upload`, {
      method: 'POST',
      body,
      token,
    });
  },
  updateFaction: (
    worldId: string,
    factionId: string,
    faction: FactionUpdateRequest,
    token: string,
  ) =>
    request<Faction>(
      `/api/worlds/${encodeURIComponent(worldId)}/factions/${encodeURIComponent(factionId)}`,
      {
        method: 'PUT',
        body: faction,
        token,
      },
    ),
  updateFactionWithImage: (
    worldId: string,
    factionId: string,
    faction: FactionUpdateRequest,
    image: Blob,
    token: string,
  ) => {
    const body = new FormData();
    body.append('faction', new Blob([JSON.stringify(faction)], { type: 'application/json' }));
    body.append('image', image, 'faction-crest.webp');
    return request<Faction>(
      `/api/worlds/${encodeURIComponent(worldId)}/factions/${encodeURIComponent(factionId)}/upload`,
      {
        method: 'PUT',
        body,
        token,
      },
    );
  },
  factionImage: (imageUrl: string, token: string) => {
    if (!imageUrl.startsWith('/api/faction-images/')) {
      return Promise.reject(new ApiError('Invalid faction image path.', 400));
    }
    return requestFactionImage(imageUrl, token);
  },
  simulate: (worldId: string, token: string) =>
    request<unknown>(`/api/worlds/${encodeURIComponent(worldId)}/simulate`, {
      method: 'POST',
      token,
    }),
  triggerEvent: (worldId: string, trigger: EventTriggerRequest, token: string) =>
    request<unknown>(`/api/worlds/${encodeURIComponent(worldId)}/simulate`, {
      method: 'POST',
      body: trigger,
      token,
    }),
  deleteEvent: (worldId: string, eventId: string, token: string) =>
    request<void>(
      `/api/worlds/${encodeURIComponent(worldId)}/events/${encodeURIComponent(eventId)}`,
      { method: 'DELETE', token },
    ),
  eventCategories: (worldId: string, token: string) =>
    request<string[]>(`/api/worlds/${encodeURIComponent(worldId)}/event-categories`, {
      token,
    }),
  simulationStatus: (worldId: string, token: string) =>
    request<SimulationStatus>(
      `/api/worlds/${encodeURIComponent(worldId)}/simulation/status`,
      { token },
    ),
  startSimulation: (
    worldId: string,
    intervalMinutes: number,
    severity: number,
    token: string,
  ) =>
    request<SimulationStatus>(
      `/api/worlds/${encodeURIComponent(worldId)}/simulation/start`,
      {
        method: 'POST',
        body: { intervalMinutes, severity },
        token,
      },
    ),
  stopSimulation: (worldId: string, token: string) =>
    request<SimulationStatus>(
      `/api/worlds/${encodeURIComponent(worldId)}/simulation/stop`,
      { method: 'POST', token },
    ),
};
