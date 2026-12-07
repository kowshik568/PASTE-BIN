import type {
  ApiErrorResponse,
  CreatePasteRequest,
  CreatePasteResponse,
  RetrievePasteResponse,
  UserPasteSummary,
} from '../types/paste.ts';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, string[]>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, string[]>
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  try {
    const body = (await response.json()) as Partial<ApiErrorResponse>;
    return new ApiClientError(
      response.status,
      body.code ?? (response.status === 404 ? 'NOT_FOUND' : 'SERVER_ERROR'),
      body.error ?? 'Request failed. Please try again.',
      body.details
    );
  } catch {
    return new ApiClientError(
      response.status,
      response.status === 404 ? 'NOT_FOUND' : 'SERVER_ERROR',
      response.status === 404
        ? 'Paste not found.'
        : 'Server returned an unexpected response.'
    );
  }
}

export async function createPasteApi(
  payload: CreatePasteRequest,
  idToken?: string | null
): Promise<CreatePasteResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }

  let response: Response;
  try {
    response = await fetch('/api/pastes', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the server. Check your network connection and try again.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as CreatePasteResponse;
}

/**
 * Single-flight deduplication prevents accidental double view-count increments
 * if React StrictMode or duplicate mounts request the same paste simultaneously.
 */
const inflightPasteFetches = new Map<string, Promise<RetrievePasteResponse>>();

export async function fetchPasteApi(
  id: string,
  requestKey: string
): Promise<RetrievePasteResponse> {
  const cacheKey = `${id}::${requestKey}`;
  const existing = inflightPasteFetches.get(cacheKey);
  if (existing) {
    return existing;
  }

  const promise = (async () => {
    let response: Response;
    try {
      response = await fetch(`/api/pastes/${encodeURIComponent(id)}`, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
        },
      });
    } catch {
      throw new ApiClientError(
        0,
        'NETWORK_ERROR',
        'Unable to reach the server. Check your network connection and try again.'
      );
    }

    if (!response.ok) {
      throw await parseErrorResponse(response);
    }

    return (await response.json()) as RetrievePasteResponse;
  })();

  inflightPasteFetches.set(cacheKey, promise);

  try {
    return await promise;
  } finally {
    // Allow subsequent intentional reloads or navigations to trigger a fresh fetch.
    setTimeout(() => {
      if (inflightPasteFetches.get(cacheKey) === promise) {
        inflightPasteFetches.delete(cacheKey);
      }
    }, 250);
  }
}

export async function fetchMyPastesApi(idToken: string): Promise<UserPasteSummary[]> {
  let response: Response;
  try {
    response = await fetch('/api/my-pastes', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the server. Check your network connection and try again.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const data = (await response.json()) as { pastes: UserPasteSummary[] };
  return data.pastes;
}

export async function deletePasteApi(id: string, idToken: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`/api/pastes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the server. Check your network connection and try again.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
}
