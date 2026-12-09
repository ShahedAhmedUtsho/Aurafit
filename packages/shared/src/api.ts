/** Pagination metadata returned with every paginated list. */
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** One field-level validation problem, e.g. { field: "body.email", message: "Invalid email" }. */
export interface FieldError {
  field: string;
  message: string;
}

/** Standard API response shape (see CLAUDE.md). `errors` is only set on 422 validation errors. */
export interface ApiResponse<TData = unknown, TMeta = unknown> {
  success: boolean;
  message?: string;
  data?: TData;
  meta?: TMeta;
  errors?: FieldError[];
}

export type PaginatedResponse<TItem> = ApiResponse<TItem[], PaginationMeta>;

export interface HealthData {
  database: "up" | "down";
}

export type HealthResponse = ApiResponse<HealthData>;
