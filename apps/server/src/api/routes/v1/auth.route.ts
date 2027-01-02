import fastifyFormbody from '@fastify/formbody';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import { ROLES } from '../../../config/constants.config.js';
import { AppleAuth, GoogleAuth } from '../../../services/federated.service.js';
import AuthController from '../../controllers/auth.controller.js';
import { Guard } from '../../hooks/guard.hook.js';
import { demoCaptcha } from '../../modules/captcha.module.js';
import {
  appleCallbackGetSchema,
  appleCallbackSchema,
  confirmBodySchema,
  demoBodySchema,
  demoChallengeResponseSchema,
  discourseQuerySchema,
  discourseResponseSchema,
  emailBodySchema,
  emailResponseSchema,
  googleCallbackQuerySchema,
  loginBodySchema,
  loginResponseSchema,
  logoutResponseSchema,
  oauthUrlResponseSchema,
  passkeyAuthenticationOptionsBodySchema,
  passkeyAuthenticationOptionsResponseSchema,
  passkeyAuthenticationVerifyBodySchema,
  passkeySignUpBodySchema,
  passkeySignUpOptionsBodySchema,
  passkeySignUpOptionsResponseSchema,
  passkeySignUpResponseSchema,
  registerBodySchema,
  registerResponseSchema,
  resetPasswordBodySchema,
  resetRequestResponseSchema,
  statusResponseSchema,
} from '../../schemas/auth.schema.js';

export default function routes(
  instance: FastifyInstance,
  _options: unknown,
  done: () => void,
) {
  const server = instance.withTypeProvider<ZodTypeProvider>();

  server.register(fastifyFormbody);

  // Limits per IP. Each demo login needs a new challenge.
  const demoChallengeRateLimit = instance.rateLimit({
    max: 30,
    timeWindow: '10 minutes',
  });
  const demoRateLimit = instance.rateLimit({
    max: 10,
    timeWindow: '10 minutes',
  });
  const passkeyRateLimit = instance.rateLimit({
    max: 10,
    timeWindow: '1 minute',
  });
  const passkeySignUpRateLimit = instance.rateLimit({
    max: 10,
    timeWindow: '1 minute',
  });

  server.post(
    '/register',
    {
      schema: {
        body: registerBodySchema,
        response: { 200: registerResponseSchema },
      },
    },
    AuthController.register,
  );

  server.post(
    '/login',
    {
      schema: {
        body: loginBodySchema,
        response: { 200: loginResponseSchema },
      },
    },
    AuthController.login,
  );

  server.post(
    '/passkey/register/options',
    {
      onRequest: passkeySignUpRateLimit,
      schema: {
        body: passkeySignUpOptionsBodySchema,
        response: { 200: passkeySignUpOptionsResponseSchema },
      },
    },
    AuthController.passkeySignUpOptions,
  );

  server.post(
    '/passkey/register',
    {
      onRequest: passkeySignUpRateLimit,
      schema: {
        body: passkeySignUpBodySchema,
        response: { 200: passkeySignUpResponseSchema },
      },
    },
    AuthController.passkeySignUp,
  );

  server.post(
    '/passkey/options',
    {
      onRequest: passkeyRateLimit,
      schema: {
        body: passkeyAuthenticationOptionsBodySchema,
        response: { 200: passkeyAuthenticationOptionsResponseSchema },
      },
    },
    AuthController.passkeyOptions,
  );

  server.post(
    '/passkey/verify',
    {
      onRequest: passkeyRateLimit,
      schema: {
        body: passkeyAuthenticationVerifyBodySchema,
        response: { 200: loginResponseSchema },
      },
    },
    AuthController.passkeyVerify,
  );

  server.get(
    '/demo/challenge',
    {
      onRequest: demoChallengeRateLimit,
      schema: { response: { 200: demoChallengeResponseSchema } },
    },
    demoCaptcha.challengeHandler,
  );

  server.post(
    '/demo',
    {
      onRequest: demoRateLimit,
      preHandler: demoCaptcha.middleware(),
      schema: {
        body: demoBodySchema,
        response: { 200: loginResponseSchema },
      },
    },
    AuthController.demo,
  );

  server.get(
    '/logout',
    {
      schema: { response: { 200: logoutResponseSchema } },
    },
    AuthController.logout,
  );

  server.patch(
    '/confirm',
    {
      schema: {
        body: confirmBodySchema,
        response: { 200: emailResponseSchema },
      },
    },
    AuthController.confirmMail,
  );

  server.post(
    '/reset',
    {
      schema: {
        body: emailBodySchema,
        response: { 200: resetRequestResponseSchema },
      },
    },
    AuthController.resetRequest,
  );

  server.patch(
    '/reset',
    {
      schema: {
        body: resetPasswordBodySchema,
        response: { 200: emailResponseSchema },
      },
    },
    AuthController.resetPassword,
  );

  server.patch(
    '/unsubscribe',
    {
      schema: {
        body: emailBodySchema,
        response: { 200: emailResponseSchema },
      },
    },
    AuthController.unsubscribeRequest,
  );

  server.get(
    '/discourse',
    {
      preHandler: Guard.authorize([ROLES.read, ROLES.admin, ROLES.user]),
      schema: {
        querystring: discourseQuerySchema,
        response: { 200: discourseResponseSchema },
      },
    },
    AuthController.discourse,
  );

  server.get(
    '/google',
    {
      schema: { response: { 200: oauthUrlResponseSchema } },
    },
    async () => {
      const google = GoogleAuth.getInstance();
      return { url: google.generateAuthUrl() };
    },
  );

  server.get(
    '/google/callback',
    {
      schema: { querystring: googleCallbackQuerySchema },
    },
    AuthController.google,
  );

  server.get(
    '/apple',
    {
      schema: { response: { 200: oauthUrlResponseSchema } },
    },
    async () => {
      const apple = AppleAuth.getInstance();
      return { url: apple.generateAuthUrl() };
    },
  );

  server.post(
    '/apple/callback',
    {
      schema: { body: appleCallbackSchema },
    },
    AuthController.apple,
  );

  server.get(
    '/apple/callback',
    {
      schema: { querystring: appleCallbackGetSchema },
    },
    AuthController.apple,
  );

  server.get(
    '/ping',
    {
      schema: { response: { 200: statusResponseSchema } },
      preHandler: Guard.authorize([ROLES.read, ROLES.admin, ROLES.user]),
    },
    async () => ({ status: 'ok' }),
  );

  done();
}
