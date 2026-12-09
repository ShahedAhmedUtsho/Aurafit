import type { FieldError } from "@aurafit/shared";

/**
 * An expected, safe-to-show error. Its message is sent to the client as-is,
 * so never put internal details (SQL, stack, secrets) in it.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly errors?: FieldError[];

  constructor(statusCode: number, message: string, errors?: FieldError[]) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.errors = errors;
  }

  static badRequest(message = "Bad request") {
    return new AppError(400, message);
  }
  static unauthorized(message = "You need to log in") {
    return new AppError(401, message);
  }
  static forbidden(message = "You do not have permission to do this") {
    return new AppError(403, message);
  }
  static notFound(message = "Not found") {
    return new AppError(404, message);
  }
  static conflict(message = "This conflicts with existing data") {
    return new AppError(409, message);
  }
}
