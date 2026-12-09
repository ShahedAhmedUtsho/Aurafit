import type { FieldError } from "@aurafit/shared";
import type { RequestHandler } from "express";
import type { z } from "zod";
import { AppError } from "../utils/AppError.js";

interface RequestSchemas {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
}

/**
 * Validate req.body / req.query / req.params with Zod schemas (from packages/shared).
 * On success the parsed values (with defaults and coercion applied) replace the
 * originals. On failure: 422 with one { field, message } per problem.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, _res, next) => {
    const errors: FieldError[] = [];

    for (const part of ["params", "query", "body"] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part]);
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({ field: [part, ...issue.path].join("."), message: issue.message });
        }
        continue;
      }
      // Express 5 exposes req.query through a getter, so define our own property instead.
      Object.defineProperty(req, part, {
        value: result.data,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }

    if (errors.length > 0) {
      next(new AppError(422, "Validation failed", errors));
      return;
    }
    next();
  };
}
