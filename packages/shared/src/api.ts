/** Standard API response shape (see CLAUDE.md). */
export interface ApiResponse<TData = unknown, TMeta = unknown> {
  success: boolean;
  message?: string;
  data?: TData;
  meta?: TMeta;
}

export type HealthResponse = ApiResponse<never>;
