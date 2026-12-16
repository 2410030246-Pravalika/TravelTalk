let inMemoryAuthToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'XMLHttpRequest');

  if (inMemoryAuthToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
  }

  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  let data: Record<string, unknown> | null = null;
  if (isJson) {
    try {
      const parsed: unknown = await response.json();
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        data = parsed as Record<string, unknown>;
      }
    } catch {
      if (response.ok) {
        throw new ApiError('Unexpected server response format. Please try again.', response.status);
      }
    }
  }

  if (
    response.status === 401 &&
    !/\/api\/auth\/(login|register|signup|forgot-password|reset-password)(?:\?|$)/.test(url)
  ) {
    window.dispatchEvent(new Event('traveltalk:session-expired'));
  }

  if (!response.ok) {
    const message =
      response.status === 504
        ? 'The service took too long to respond. Please try again.'
        : response.status >= 500
          ? 'The service is temporarily unavailable. Please try again shortly.'
          : typeof data?.detail === 'string'
            ? data.detail
            : typeof data?.error === 'string'
              ? data.error
              : `Request failed (${response.status})`;
    throw new ApiError(
      message,
      response.status
    );
  }

  if (!isJson) {
    throw new ApiError('Unexpected server response format. Please try again.', response.status);
  }

  return data as T;
}
