/**
 * The one way the browser talks to the API. Requests go to /api/... on the
 * same origin (Next.js forwards them to Express), with the session cookie.
 */
import type { ApiResponse, FieldError, PaginationMeta } from "@aurafit/shared";

export const API_BASE = "/api/v1";

/** An error the UI can show as-is: `message` is safe, human text. */
export class ApiError extends Error {
  readonly status: number;
  /** Better Auth error code, e.g. "EMAIL_NOT_VERIFIED". */
  readonly code?: string;
  /** Field problems from a 422, e.g. { field: "body.email", message }. */
  readonly errors: FieldError[];

  constructor(
    status: number,
    message: string,
    options: { code?: string; errors?: FieldError[] } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = options.code;
    this.errors = options.errors ?? [];
  }

  /** The message for one form field ("email" matches "body.email"). */
  fieldError(field: string): string | undefined {
    return this.errors.find((e) => e.field === field || e.field.endsWith(`.${field}`))?.message;
  }
}

const FALLBACK_MESSAGES: Record<number, string> = {
  0: "Can't reach AuraFit. Check your connection and try again.",
  401: "You need to log in.",
  403: "You don't have permission to do this.",
  404: "We couldn't find that.",
  413: "That's too much data to send at once.",
  429: "Too many attempts. Wait a minute and try again.",
  500: "Something went wrong on our side. Try again in a moment.",
};

export function messageFor(status: number) {
  if (FALLBACK_MESSAGES[status]) return FALLBACK_MESSAGES[status];
  if (status >= 500) return FALLBACK_MESSAGES[500]!;
  return "That didn't work. Check what you entered and try again.";
}

type Query = Record<string, string | number | boolean | undefined | null>;

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: Query) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  const qs = params.toString();
  return `${path}${qs ? `?${qs}` : ""}`;
}

/** Low level: returns the parsed JSON body, throws ApiError on any failure. */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, query, signal } = options;
  let res: Response;
  try {
    res = await fetch(buildUrl(path, query), {
      method,
      credentials: "include",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, messageFor(0));
  }

  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!res.ok) {
    const errorBody = (json ?? {}) as { message?: unknown; code?: unknown; errors?: FieldError[] };
    const message =
      typeof errorBody.message === "string" && errorBody.message
        ? errorBody.message
        : messageFor(res.status);
    throw new ApiError(res.status, message, {
      code: typeof errorBody.code === "string" ? errorBody.code : undefined,
      errors: Array.isArray(errorBody.errors) ? errorBody.errors : [],
    });
  }
  return json as T;
}

/** For /api/v1 endpoints with the { success, data } shape: returns `data`. */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const body = await request<ApiResponse<T>>(`${API_BASE}${path}`, options);
  return body.data as T;
}

export interface Page<T> {
  items: T[];
  meta: PaginationMeta;
}

/** For paginated lists: returns the items and the pagination meta. */
export async function apiPage<T>(path: string, options: RequestOptions = {}): Promise<Page<T>> {
  const body = await request<ApiResponse<T[], PaginationMeta>>(`${API_BASE}${path}`, options);
  return { items: body.data ?? [], meta: body.meta! };
}
