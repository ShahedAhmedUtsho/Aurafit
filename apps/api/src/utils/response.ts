import type { ApiResponse } from "@aurafit/shared";
import type { Response } from "express";

interface SuccessOptions<TData, TMeta> {
  data?: TData;
  message?: string;
  meta?: TMeta;
  status?: number;
}

/** Send the standard success shape: { success: true, message?, data?, meta? }. */
export function sendSuccess<TData = undefined, TMeta = undefined>(
  res: Response,
  { data, message, meta, status = 200 }: SuccessOptions<TData, TMeta> = {},
) {
  const body: ApiResponse<TData, TMeta> = { success: true };
  if (message !== undefined) body.message = message;
  if (data !== undefined) body.data = data;
  if (meta !== undefined) body.meta = meta;
  return res.status(status).json(body);
}

export function sendCreated<TData>(res: Response, data: TData, message?: string) {
  return sendSuccess(res, { data, message, status: 201 });
}
