import { z } from 'zod';

import { base64urlSchema, jsonDateSchema } from './common.schema.js';

export const patchBodySchema = z.object({
  password: z.string().trim().optional(),
  newPassword: z.string().trim().min(8).max(128).optional(),
  email: z.email().max(100).optional(),
  username: z.string().optional(),
  lang: z.string().optional(),
  format: z.string().optional(),
  saved_company: z.number().optional(),
  sound: z.boolean().optional(),
  todo: z.boolean().optional(),
  acdate: z.boolean().optional(),
  newsletter: z.boolean().optional(),
});
export type PatchBody = z.infer<typeof patchBodySchema>;

export const deleteBodySchema = z.object({
  password: z.string().trim(),
});
export type DeleteBody = z.infer<typeof deleteBodySchema>;

export const checkPasswordBodySchema = z.object({
  password: z.string().trim(),
});
export type CheckPasswordBody = z.infer<typeof checkPasswordBodySchema>;

export const changeCompanyBodySchema = z
  .object({
    saved_company: z.number(),
  })
  .loose();
export type ChangeCompanyBody = z.infer<typeof changeCompanyBodySchema>;

export const deleteFederatedCredentialsParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});
export type DeleteFederatedCredentialsParams = z.infer<
  typeof deleteFederatedCredentialsParamsSchema
>;

export const addFederatedCredentialsBodySchema = z.object({
  email: z.email(),
  provider: z.enum(['google', 'apple']).default('google'),
});
export type AddFederatedCredentialsBody = z.infer<
  typeof addFederatedCredentialsBodySchema
>;

export const deleteRedisSessionParamsSchema = z.object({
  id: z.string(),
});
export type DeleteRedisSessionParams = z.infer<
  typeof deleteRedisSessionParamsSchema
>;

/** Number of deleted sessions. */
export const deleteOtherSessionsResponseSchema = z.number().int();

export const passkeyDeleteParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});
export type PasskeyDeleteParams = z.infer<typeof passkeyDeleteParamsSchema>;
export const passkeyDeleteResponseSchema = z.number().int();

export const passkeyResponseSchema = z.object({
  id: z.number(),
  name: z.string(),
  created_at: jsonDateSchema.nullable(),
  last_used_at: jsonDateSchema.nullable(),
});
export const passkeyListResponseSchema = z.array(passkeyResponseSchema);

const passkeyNameSchema = z
  .string()
  .trim()
  .max(64)
  .refine((value) => {
    const isJsonContainer =
      (value.startsWith('{') && value.endsWith('}')) ||
      (value.startsWith('[') && value.endsWith(']'));
    if (!isJsonContainer) {
      return true;
    }
    try {
      JSON.parse(value);
      return false;
    } catch {
      return true;
    }
  }, 'Passkey name must be plain text, not JSON');

export const passkeyRegisterBodySchema = z.object({
  response: z.looseObject({
    id: base64urlSchema.max(1364),
    rawId: base64urlSchema.max(1364),
    response: z.looseObject({
      clientDataJSON: base64urlSchema.max(16_384),
      attestationObject: base64urlSchema.max(16_384),
      authenticatorData: base64urlSchema.max(4096).optional(),
      transports: z.array(z.string().max(32)).max(16).optional(),
      publicKeyAlgorithm: z.number().optional(),
      publicKey: base64urlSchema.max(8192).optional(),
    }),
    authenticatorAttachment: z.enum(['platform', 'cross-platform']).optional(),
    clientExtensionResults: z.looseObject({}),
    type: z.literal('public-key'),
  }),
  name: passkeyNameSchema.optional(),
});
export type PasskeyRegisterBody = z.infer<typeof passkeyRegisterBodySchema>;

export const passkeyRegistrationOptionsBodySchema = z.object({});

export const passkeyRegistrationOptionsResponseSchema = z.looseObject({
  challenge: z.string(),
  loginExpiresAt: z.string(),
  rp: z.looseObject({ id: z.string(), name: z.string() }),
  user: z.looseObject({
    id: z.string(),
    name: z.string(),
    displayName: z.string(),
  }),
  pubKeyCredParams: z.array(
    z.looseObject({ alg: z.number(), type: z.string() }),
  ),
  excludeCredentials: z
    .array(z.looseObject({ id: z.string(), type: z.string() }))
    .optional(),
  authenticatorSelection: z
    .looseObject({
      residentKey: z.string().optional(),
      userVerification: z.string().optional(),
    })
    .optional(),
  attestation: z.string().optional(),
});
