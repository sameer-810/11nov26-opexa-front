import { ApiError } from '../../shared/api/apiClient';

export const errorText = (e: unknown) => (e instanceof ApiError ? [e.message, ...e.details.map((d) => d.message).filter((m) => m !== e.message)].join(', ') : 'Something went wrong');
