import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import { ROLES } from '../../../config/constants.config.js';
import { KyselyServer } from '../../../servers/kysely.server.js';
import { cancelWizBeeRun } from '../../../services/wizbee.run.service.js';
import { mapToolError } from '../../adapters/tool_error.adapter.js';
import WizBeeController from '../../controllers/wizbee.controller.js';
import { Guard } from '../../hooks/guard.hook.js';
import {
  rateAnswer,
  saveChatFeedback,
} from '../../modules/wizbee_feedback.module.js';
import {
  executeWizBeeTool,
  wizBeeToolDefinitions,
} from '../../modules/wizbee_tools.module.js';
import {
  permissiveJsonResponseSchema,
  compatibilityQuerySchema,
  permissiveRequestSchema,
} from '../../schemas/common.schema.js';
import {
  wizBeeCancelBody,
  wizBeeCancelResponse,
  wizBeeChatFeedbackBody,
  wizBeeFeedbackResponse,
  wizBeeRatingBody,
  wizBeeSpeechBody,
  wizBeeStreamBody,
} from '../../schemas/wizbee.schema.js';

export default function routes(
  instance: FastifyInstance,
  _options: unknown,
  done: () => void,
) {
  const server = instance.withTypeProvider<ZodTypeProvider>();

  server.post(
    '/ask/stream',
    {
      preHandler: Guard.authorize([ROLES.admin, ROLES.user]),
      schema: {
        body: wizBeeStreamBody,
      },
    },
    WizBeeController.askWizBeeStream,
  );

  /** Stop a running answer of the same account before its next step. */
  server.post(
    '/ask/cancel',
    {
      preHandler: Guard.authorize([ROLES.admin, ROLES.user]),
      schema: {
        body: wizBeeCancelBody,
        response: { 200: wizBeeCancelResponse },
      },
    },
    async (request) => ({
      cancelled: cancelWizBeeRun(
        request.session.user.bee_id,
        request.body.requestId,
      ),
    }),
  );

  server.get(
    '/usage',
    {
      schema: {
        querystring: compatibilityQuerySchema,
        response: { 200: permissiveJsonResponseSchema },
      },
      preHandler: Guard.authorize([ROLES.admin, ROLES.user]),
    },
    WizBeeController.getWizBeeUsage,
  );

  /**
   * Voice-to-text for the WizBee chat input.
   *
   * Accepts a multipart upload with fields:
   *   - `audio`    : audio file (webm/ogg/mp3/wav/m4a), <= 10 MB (global multipart limit)
   *   - `language` : optional UI language hint ('de', 'en', 'fr', 'it')
   *   - `fileName` : optional original file name (extension helps Voxtral pick the demuxer)
   *
   * Returns `{ text, language }`. Write-level role required because voice
   * transcriptions are billed to the account's WizBee budget.
   */
  server.post(
    '/transcribe',
    {
      schema: {
        body: permissiveRequestSchema,
        response: { 200: permissiveJsonResponseSchema },
      },
      preHandler: Guard.authorize([ROLES.admin, ROLES.user]),
    },
    WizBeeController.transcribeWizBeeAudio,
  );

  /**
   * Text-to-speech for the spoken summary of a WizBee answer. Returns an MP3.
   * Write-level role required because the audio is billed to the WizBee budget.
   */
  server.post(
    '/speech',
    {
      schema: { body: wizBeeSpeechBody },
      preHandler: Guard.authorize([ROLES.admin, ROLES.user]),
    },
    WizBeeController.speakWizBeeText,
  );

  /** Thumbs up or down, stored as an anonymous count. */
  server.post(
    '/feedback',
    {
      preHandler: Guard.authorize([ROLES.admin, ROLES.user]),
      schema: {
        body: wizBeeRatingBody,
        response: { 200: wizBeeFeedbackResponse },
      },
    },
    async (request) => {
      await rateAnswer(
        KyselyServer.getInstance().db,
        request.session.user.bee_id,
        request.body,
      );
      return { saved: true as const };
    },
  );

  /** A chat with an optional comment that the user sends to b.tree. */
  server.post(
    '/feedback/chat',
    {
      preHandler: Guard.authorize([ROLES.admin, ROLES.user]),
      schema: {
        body: wizBeeChatFeedbackBody,
        response: { 200: wizBeeFeedbackResponse },
      },
    },
    async (request) => {
      await saveChatFeedback(
        KyselyServer.getInstance().db,
        {
          beeId: request.session.user.bee_id,
          companyId: request.session.user.user_id,
        },
        request.body,
      );
      return { saved: true as const };
    },
  );

  // Register WizBee tools routes
  for (const toolDef of wizBeeToolDefinitions) {
    server.post(`/tools/${toolDef.name}`, {
      preHandler: Guard.authorize([ROLES.admin, ROLES.user]),
      schema: {
        description: toolDef.description,
        body: toolDef.parameters,
        response: { 200: permissiveJsonResponseSchema },
      },
      handler: async (request, reply) => {
        const user = request.session?.user;
        if (!user) {
          reply.statusCode = 401;
          return { error: 'Unauthorized' };
        }
        const context = {
          userId: user.user_id,
          beeId: user.bee_id,
          rank: user.rank,
        };
        const result = await executeWizBeeTool(
          KyselyServer.getInstance().db,
          toolDef.name,
          request.body,
          context,
        );

        if (
          result &&
          typeof result === 'object' &&
          (result as { ok?: unknown }).ok === false
        ) {
          const error =
            (result as { error?: Record<string, unknown> }).error ?? {};
          throw mapToolError(error);
        }

        return result;
      },
    });
  }

  done();
}
