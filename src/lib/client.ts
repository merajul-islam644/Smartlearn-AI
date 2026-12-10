"use client";

/* Client fetch helpers with a consistent error shape. Every mutation goes
   through here so API errors always surface as actionable messages. */

export interface ApiError {
  code: string;
  message: string;
  hint?: string;
}

export class RequestFailed extends Error {
  apiError: ApiError;
  status: number;
  constructor(status: number, apiError: ApiError) {
    super(apiError.message);
    this.status = status;
    this.apiError = apiError;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers:
      init?.body instanceof FormData
        ? init?.headers
        : { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    let payload: { error?: ApiError } | null = null;
    try {
      payload = await res.json();
    } catch {
      // non-JSON error
    }
    throw new RequestFailed(
      res.status,
      payload?.error ?? {
        code: "network_error",
        message: "The request could not be completed.",
        hint: "Check your connection and try again.",
      },
    );
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : {}) as T;
}

export const api = {
  get: <T>(url: string) => request<T>(url),
  post: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: "PATCH", body: body === undefined ? undefined : JSON.stringify(body) }),
  del: <T>(url: string) => request<T>(url, { method: "DELETE" }),
  upload: <T>(url: string, form: FormData) => request<T>(url, { method: "POST", body: form }),
};
