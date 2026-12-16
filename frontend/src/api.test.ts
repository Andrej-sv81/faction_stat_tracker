import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function csrfResponse(): Response {
  return jsonResponse({ headerName: 'X-XSRF-TOKEN', token: 'csrf-value' });
}

describe('frontend API client', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('submits login credentials with cookies and returns an access-token pair', async () => {
    const tokens = {
      accessToken: 'access-value',
      tokenType: 'Bearer',
      expiresIn: 900,
      email: 'keeper@example.test',
    };
    fetchMock.mockResolvedValueOnce(jsonResponse(tokens));

    await expect(api.login('keeper@example.test', 'a-long-password')).resolves.toEqual(tokens);

    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('http://localhost:8080/api/auth/login');
    expect(options?.method).toBe('POST');
    expect(options?.credentials).toBe('include');
    expect(JSON.parse(String(options?.body))).toEqual({
      email: 'keeper@example.test',
      password: 'a-long-password',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('preserves the unverified-account code from failed login responses', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          error: 'Verify your email address before signing in.',
          code: 'EMAIL_NOT_VERIFIED',
        },
        401,
      ),
    );

    await expect(api.login('keeper@example.test', 'a-long-password')).rejects.toMatchObject({
      status: 401,
      code: 'EMAIL_NOT_VERIFIED',
    });
  });

  it('submits registration without creating a signed-in session', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 202 }));

    await expect(
      api.register('keeper@example.test', 'a-long-password'),
    ).resolves.toBeUndefined();

    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('http://localhost:8080/api/auth/register');
    expect(options?.method).toBe('POST');
    expect(JSON.parse(String(options?.body))).toEqual({
      email: 'keeper@example.test',
      password: 'a-long-password',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends CSRF-protected email verification requests and confirmations', async () => {
    fetchMock
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(new Response(null, { status: 202 }))
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(
      api.requestEmailVerification('keeper@example.test'),
    ).resolves.toBeUndefined();
    await expect(api.verifyEmail('one-time-token')).resolves.toBeUndefined();

    const [requestUrl, requestOptions] = fetchMock.mock.calls[1];
    expect(String(requestUrl)).toBe('http://localhost:8080/api/auth/email-verification/request');
    expect(new Headers(requestOptions?.headers).get('X-XSRF-TOKEN')).toBe('csrf-value');
    expect(JSON.parse(String(requestOptions?.body))).toEqual({
      email: 'keeper@example.test',
    });

    const [confirmUrl, confirmOptions] = fetchMock.mock.calls[3];
    expect(String(confirmUrl)).toBe('http://localhost:8080/api/auth/email-verification/confirm');
    expect(new Headers(confirmOptions?.headers).get('X-XSRF-TOKEN')).toBe('csrf-value');
    expect(JSON.parse(String(confirmOptions?.body))).toEqual({
      token: 'one-time-token',
    });
  });

  it('fetches a CSRF token before changing a world and sends it with the bearer token', async () => {
    fetchMock
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(jsonResponse({ id: 'world-1', name: 'Ashen Marches' }, 201));

    await api.createWorld('Ashen Marches', 'A cold frontier', 'access-value');

    const [csrfUrl, csrfOptions] = fetchMock.mock.calls[0];
    expect(String(csrfUrl)).toBe('http://localhost:8080/api/auth/csrf');
    expect(csrfOptions?.credentials).toBe('include');

    const [worldUrl, worldOptions] = fetchMock.mock.calls[1];
    const headers = new Headers(worldOptions?.headers);
    expect(String(worldUrl)).toBe('http://localhost:8080/api/worlds');
    expect(worldOptions?.method).toBe('POST');
    expect(headers.get('Authorization')).toBe('Bearer access-value');
    expect(headers.get('X-XSRF-TOKEN')).toBe('csrf-value');
    expect(JSON.parse(String(worldOptions?.body))).toEqual({
      name: 'Ashen Marches',
      description: 'A cold frontier',
    });
  });

  it('loads periodic simulation status and sends CSRF-protected start and stop requests', async () => {
    const status = {
      running: true,
      intervalMinutes: 5,
      severity: 0.5,
      lastError: null,
    };
    fetchMock
      .mockResolvedValueOnce(jsonResponse(status))
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(jsonResponse(status))
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(jsonResponse({ ...status, running: false }));

    await expect(api.simulationStatus('world/1', 'access-value')).resolves.toEqual(status);
    await api.startSimulation('world/1', 5, 0.5, 'access-value');
    await api.stopSimulation('world/1', 'access-value');

    const [statusUrl, statusOptions] = fetchMock.mock.calls[0];
    expect(String(statusUrl)).toBe('http://localhost:8080/api/worlds/world%2F1/simulation/status');
    expect(statusOptions?.method).toBe('GET');
    expect(new Headers(statusOptions?.headers).get('Authorization')).toBe('Bearer access-value');

    const [startUrl, startOptions] = fetchMock.mock.calls[2];
    expect(String(startUrl)).toBe('http://localhost:8080/api/worlds/world%2F1/simulation/start');
    expect(startOptions?.method).toBe('POST');
    expect(JSON.parse(String(startOptions?.body))).toEqual({
      intervalMinutes: 5,
      severity: 0.5,
    });
    expect(new Headers(startOptions?.headers).get('X-XSRF-TOKEN')).toBe('csrf-value');

    const [stopUrl, stopOptions] = fetchMock.mock.calls[4];
    expect(String(stopUrl)).toBe('http://localhost:8080/api/worlds/world%2F1/simulation/stop');
    expect(stopOptions?.method).toBe('POST');
    expect(new Headers(stopOptions?.headers).get('X-XSRF-TOKEN')).toBe('csrf-value');
  });

  it('loads event categories and submits a category-triggered event with faction choices', async () => {
    const categories = ['Warfare & Security'];
    fetchMock
      .mockResolvedValueOnce(jsonResponse(categories))
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(jsonResponse({ message: 'House Veyr' }));

    await expect(api.eventCategories('world/1', 'access-value')).resolves.toEqual(categories);
    await api.triggerEvent(
      'world/1',
      {
        category: 'Warfare & Security',
        targetFactionId: 'faction-1',
        secondTargetFactionId: 'RANDOM',
        severity: 0.5,
      },
      'access-value',
    );

    const [categoriesUrl, categoriesOptions] = fetchMock.mock.calls[0];
    expect(String(categoriesUrl)).toBe(
      'http://localhost:8080/api/worlds/world%2F1/event-categories',
    );
    expect(categoriesOptions?.method).toBe('GET');

    const [eventUrl, eventOptions] = fetchMock.mock.calls[2];
    expect(String(eventUrl)).toBe('http://localhost:8080/api/worlds/world%2F1/simulate');
    expect(eventOptions?.method).toBe('POST');
    expect(JSON.parse(String(eventOptions?.body))).toEqual({
      category: 'Warfare & Security',
      targetFactionId: 'faction-1',
      secondTargetFactionId: 'RANDOM',
      severity: 0.5,
    });
    expect(new Headers(eventOptions?.headers).get('X-XSRF-TOKEN')).toBe('csrf-value');
  });

  it('updates and deletes a world using its encoded ID and CSRF protection', async () => {
    const updatedWorld = { id: 'world/1', name: 'Ashen Marches', description: 'A new age' };
    fetchMock
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(jsonResponse(updatedWorld))
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(
      api.updateWorld('world/1', 'Ashen Marches', 'A new age', 'access-value'),
    ).resolves.toEqual(updatedWorld);
    await expect(api.deleteWorld('world/1', 'access-value')).resolves.toBeUndefined();

    const [updateUrl, updateOptions] = fetchMock.mock.calls[1];
    expect(String(updateUrl)).toBe('http://localhost:8080/api/worlds/world%2F1');
    expect(updateOptions?.method).toBe('PUT');
    expect(new Headers(updateOptions?.headers).get('Authorization')).toBe('Bearer access-value');
    expect(new Headers(updateOptions?.headers).get('X-XSRF-TOKEN')).toBe('csrf-value');
    expect(JSON.parse(String(updateOptions?.body))).toEqual({
      name: 'Ashen Marches',
      description: 'A new age',
    });

    const [deleteUrl, deleteOptions] = fetchMock.mock.calls[3];
    expect(String(deleteUrl)).toBe('http://localhost:8080/api/worlds/world%2F1');
    expect(deleteOptions?.method).toBe('DELETE');
    expect(new Headers(deleteOptions?.headers).get('Authorization')).toBe('Bearer access-value');
    expect(new Headers(deleteOptions?.headers).get('X-XSRF-TOKEN')).toBe('csrf-value');
  });

  it('deletes the authenticated account with CSRF protection', async () => {
    fetchMock
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(api.deleteAccount('access-value')).resolves.toBeUndefined();

    const [deleteUrl, deleteOptions] = fetchMock.mock.calls[1];
    expect(String(deleteUrl)).toBe('http://localhost:8080/api/auth/account');
    expect(deleteOptions?.method).toBe('DELETE');
    expect(new Headers(deleteOptions?.headers).get('Authorization')).toBe('Bearer access-value');
    expect(new Headers(deleteOptions?.headers).get('X-XSRF-TOKEN')).toBe('csrf-value');
  });

  it('deletes factions and events using encoded IDs and CSRF protection', async () => {
    fetchMock
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(api.deleteFaction('world/1', 'faction/1', 'access-value')).resolves.toBeUndefined();
    await expect(api.deleteEvent('world/1', 'event/1', 'access-value')).resolves.toBeUndefined();

    const [factionUrl, factionOptions] = fetchMock.mock.calls[1];
    expect(String(factionUrl)).toBe(
      'http://localhost:8080/api/worlds/world%2F1/factions/faction%2F1',
    );
    expect(factionOptions?.method).toBe('DELETE');
    expect(new Headers(factionOptions?.headers).get('Authorization')).toBe('Bearer access-value');
    expect(new Headers(factionOptions?.headers).get('X-XSRF-TOKEN')).toBe('csrf-value');

    const [eventUrl, eventOptions] = fetchMock.mock.calls[3];
    expect(String(eventUrl)).toBe(
      'http://localhost:8080/api/worlds/world%2F1/events/event%2F1',
    );
    expect(eventOptions?.method).toBe('DELETE');
    expect(new Headers(eventOptions?.headers).get('Authorization')).toBe('Bearer access-value');
    expect(new Headers(eventOptions?.headers).get('X-XSRF-TOKEN')).toBe('csrf-value');
  });

  it('creates a faction with an image using an authenticated multipart request', async () => {
    const faction = {
      name: 'House Veyr',
      alignment: 'Lawful Neutral',
      power: 50,
      wealth: 50,
      manpower: 50,
      influence: 50,
      territory: 10,
      description: 'A border house',
      imageUrl: '',
    };
    fetchMock
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(jsonResponse({ id: 'faction-1', ...faction }));

    await api.createFactionWithImage(
      'world/1',
      faction,
      new Blob(['RIFF----WEBP'], { type: 'image/webp' }),
      'access-value',
    );

    const [url, options] = fetchMock.mock.calls[1];
    const headers = new Headers(options?.headers);
    const body = options?.body as FormData;
    expect(String(url)).toBe('http://localhost:8080/api/worlds/world%2F1/factions/upload');
    expect(options?.method).toBe('POST');
    expect(headers.get('Authorization')).toBe('Bearer access-value');
    expect(headers.get('X-XSRF-TOKEN')).toBe('csrf-value');
    expect(headers.has('Content-Type')).toBe(false);
    expect(JSON.parse(await (body.get('faction') as Blob).text())).toEqual(faction);
    expect(body.get('image')).toBeInstanceOf(File);
    expect((body.get('image') as File).type).toBe('image/webp');
  });

  it('updates faction fields with the version required for optimistic locking', async () => {
    const faction = {
      id: 'faction/1',
      version: 4,
      name: 'House Veyr',
      alignment: 'Lawful Neutral',
      power: 75,
      wealth: 50,
      manpower: 50,
      influence: 50,
      territory: 10,
      description: 'A border house',
      imageUrl: 'https://example.test/crest.webp',
    };
    fetchMock
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(jsonResponse(faction));

    await expect(
      api.updateFaction(
        'world/1',
        'faction/1',
        {
          ...faction,
          imageUrl: faction.imageUrl,
        },
        'access-value',
      ),
    ).resolves.toEqual(faction);

    const [url, options] = fetchMock.mock.calls[1];
    expect(String(url)).toBe(
      'http://localhost:8080/api/worlds/world%2F1/factions/faction%2F1',
    );
    expect(options?.method).toBe('PUT');
    expect(new Headers(options?.headers).get('X-XSRF-TOKEN')).toBe('csrf-value');
    expect(JSON.parse(String(options?.body))).toMatchObject({
      version: 4,
      name: 'House Veyr',
      power: 75,
    });
  });

  it('updates faction details and replaces the image using multipart data', async () => {
    const faction = {
      id: 'faction-1',
      version: 5,
      name: 'House Veyr',
      alignment: 'Lawful Neutral',
      power: 50,
      wealth: 50,
      manpower: 50,
      influence: 50,
      territory: 10,
      description: 'A border house',
      imageUrl: '/api/faction-images/new-image',
    };
    fetchMock
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(jsonResponse(faction));

    await api.updateFactionWithImage(
      'world-1',
      'faction-1',
      { ...faction, imageUrl: '', version: 4 },
      new Blob(['RIFF----WEBP'], { type: 'image/webp' }),
      'access-value',
    );

    const [url, options] = fetchMock.mock.calls[1];
    const body = options?.body as FormData;
    expect(String(url)).toBe(
      'http://localhost:8080/api/worlds/world-1/factions/faction-1/upload',
    );
    expect(options?.method).toBe('PUT');
    expect(new Headers(options?.headers).get('Content-Type')).toBeNull();
    expect(JSON.parse(await (body.get('faction') as Blob).text())).toMatchObject({
      version: 4,
      imageUrl: '',
    });
    expect(body.get('image')).toBeInstanceOf(File);
  });

  it('fetches private faction images with the access token', async () => {
    const image = new Blob(['webp-bytes'], { type: 'image/webp' });
    fetchMock.mockResolvedValueOnce(new Response(image, { status: 200 }));

    await expect(
      api.factionImage('/api/faction-images/image-id', 'access-value'),
    ).resolves.toBeInstanceOf(Blob);

    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('http://localhost:8080/api/faction-images/image-id');
    expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer access-value');
    expect(new Headers(options?.headers).get('Accept')).toBe('image/webp');
  });

  it('accepts the bodyless 202 response from a password recovery request', async () => {
    fetchMock
      .mockResolvedValueOnce(csrfResponse())
      .mockResolvedValueOnce(new Response(null, { status: 202 }));

    await expect(api.requestPasswordReset('keeper@example.test')).resolves.toBeUndefined();
  });

  it('preserves the server error message and HTTP status', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Invalid credentials' }, 401));

    await expect(api.login('keeper@example.test', 'wrong-password')).rejects.toMatchObject({
      name: 'ApiError',
      message: 'Invalid credentials',
      status: 401,
    } satisfies Partial<ApiError>);
  });
});
