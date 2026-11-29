import type { AckError } from '@petal/protocol';

export class AppError extends Error {
    constructor(
        readonly code: AckError['code'],
        message: string,
    ) {
        super(message);
    }
}
