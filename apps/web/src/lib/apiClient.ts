// API client with automatic token refresh and request retry

let accessToken: string | null = null;
let refreshPromise: Promise<string> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

async function refreshAccessToken(): Promise<string> {
  // Serialize concurrent refresh requests
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Refresh failed');
      }

      const data = await response.json();
      const newToken = data.accessToken;
      setAccessToken(newToken);
      return newToken;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Array<{ field: string; message: string }>;
}

export class ApiClientError extends Error {
  constructor(
    public statusCode: number,
    public error: ApiError,
  ) {
    super(error.message);
    this.name = 'ApiClientError';
  }
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

export async function apiClient<T = unknown>(
  url: string,
  options: RequestOptions = {},
): Promise<T> {
  const { body, headers = {}, ...restOptions } = options;

  const requestHeaders: HeadersInit = {
    ...headers,
  };

  if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  if (accessToken) {
    requestHeaders['Authorization'] = `Bearer ${accessToken}`;
  }

  const requestOptions: RequestInit = {
    ...restOptions,
    headers: requestHeaders,
    credentials: 'include',
  };

  if (body !== undefined) {
    requestOptions.body = JSON.stringify(body);
  }

  let response = await fetch(url, requestOptions);

  // Handle 401 TOKEN_EXPIRED: refresh and retry
  if (response.status === 401) {
    const errorData = await response.json().catch(() => null);
    
    if (errorData?.error?.code === 'TOKEN_EXPIRED') {
      try {
        const newToken = await refreshAccessToken();
        
        // Retry original request with new token
        requestHeaders['Authorization'] = `Bearer ${newToken}`;
        response = await fetch(url, {
          ...requestOptions,
          headers: requestHeaders,
        });
      } catch (refreshError) {
        // Refresh failed, clear token and let error propagate
        setAccessToken(null);
        throw new ApiClientError(401, {
          code: 'UNAUTHENTICATED',
          message: 'Session expired',
        });
      }
    }
  }

  // Handle error responses
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({
      error: {
        code: 'UNKNOWN_ERROR',
        message: 'An unexpected error occurred',
      },
    }));

    throw new ApiClientError(response.status, errorData.error);
  }

  // Handle empty responses (204 No Content)
  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}
