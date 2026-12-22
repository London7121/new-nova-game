import { z } from 'zod';

import { ErrorCode } from './errors.js';

export const responseMetaSchema = z.object({
  requestId: z.string().min(1),
});
export type ResponseMeta = z.infer<typeof responseMetaSchema>;

/** Success envelope: `{ data, meta: { requestId } }` (GDD §15). */
export function successEnvelopeSchema<T extends z.ZodType>(data: T) {
  return z.object({ data, meta: responseMetaSchema });
}
export interface SuccessEnvelope<T> {
  data: T;
  meta: ResponseMeta;
}

export const errorCodeSchema = z.enum(ErrorCode);

export const apiErrorSchema = z.object({
  code: errorCodeSchema,
  message: z.string(),
  details: z.record(z.string(), z.unknown()),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

/** Error envelope: `{ error: { code, message, details }, meta: { requestId } }` (GDD §15). */
export const errorEnvelopeSchema = z.object({
  error: apiErrorSchema,
  meta: responseMetaSchema,
});
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;
