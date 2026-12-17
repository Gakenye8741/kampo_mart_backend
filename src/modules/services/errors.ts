// src/services/errors.ts
export class ServiceError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly httpStatus: number = 400
  ) {
    super(message);
    this.name = "ServiceError";
  }
}

export function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "23505"
  );
}

export const notFound = (what: string) =>
  new ServiceError(`${what} not found`, "NOT_FOUND", 404);

export const forbidden = (msg = "Forbidden") =>
  new ServiceError(msg, "FORBIDDEN", 403);

export const conflict = (msg: string) => new ServiceError(msg, "CONFLICT", 409);