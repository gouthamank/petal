import type { AckError } from '@petal/protocol';

export const httpStatus: Record<AckError['code'], number> = {
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    UPGRADE_REQUIRED: 426,
    RATE_LIMITED: 429,
    INTERNAL: 500,
};

export class AppError extends Error {
    constructor(
        readonly code: AckError['code'],
        message: string,
    ) {
        super(message);
    }
}
