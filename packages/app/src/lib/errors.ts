import { ApiError } from './api';

export interface AuthClientError {
    message?: string;
    code?: string;
    status?: number;
}

export function errorMessage(err: unknown, fallback = 'Something went wrong. Try again.'): string {
    if (err instanceof ApiError) return err.message;
    if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
        return err.message || fallback;
    }
    return fallback;
}
