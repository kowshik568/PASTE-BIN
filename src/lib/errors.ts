import type { ApiErrorResponse, PasteUnavailableReason } from '../types/paste.ts';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, string[]>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    options?: { details?: Record<string, string[]>; cause?: unknown }
  ) {
    super(message, options?.cause ? { cause: options.cause } : undefined);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = options?.details;
  }

  toJSON(): ApiErrorResponse {
    const payload: ApiErrorResponse = {
      error: this.message,
      code: this.code,
    };
    if (this.details) {
      payload.details = this.details;
    }
    return payload;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, string[]>) {
    super(400, 'VALIDATION_ERROR', message, { details });
  }
}

export class PasteNotFoundError extends AppError {
  public readonly reason: PasteUnavailableReason;

  constructor(reason: PasteUnavailableReason) {
    const messages: Record<PasteUnavailableReason, string> = {
      NOT_FOUND: 'Paste not found.',
      EXPIRED: 'This paste has expired and is no longer available.',
      VIEW_LIMIT_EXHAUSTED: 'This paste has reached its maximum view limit.',
      DELETED: 'This paste has been deleted.',
    };
    super(404, reason, messages[reason]);
    this.reason = reason;
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required.') {
    super(401, 'UNAUTHORIZED', message);
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = 'Request payload exceeds the maximum allowed size.') {
    super(413, 'PAYLOAD_TOO_LARGE', message);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Service temporarily unavailable.', cause?: unknown) {
    super(503, 'SERVICE_UNAVAILABLE', message, { cause });
  }
}
