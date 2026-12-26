import { API_BASE_URL } from './config.ts';
import { createDragonOneApi } from './dragon-one-api.ts';

export const api = createDragonOneApi({ baseUrl: API_BASE_URL });
