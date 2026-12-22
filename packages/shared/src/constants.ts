/** The single shared persistent world. There are no parallel worlds in v1.0. */
export const WORLD_KEY = 'NOVA' as const;

export const API_BASE_PATH = '/api/v1' as const;

/** Header carrying the client-generated idempotency key on critical POSTs. */
export const IDEMPOTENCY_KEY_HEADER = 'idempotency-key' as const;

/** Header carrying the per-request correlation id. */
export const REQUEST_ID_HEADER = 'x-request-id' as const;

export const RESOURCE_CODES = ['MATTER', 'ENERGY', 'CRYSTAL', 'DATA', 'RELIC'] as const;
export type ResourceCode = (typeof RESOURCE_CODES)[number];

export const SUPPORTED_LANGUAGES = ['uz', 'en'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];
