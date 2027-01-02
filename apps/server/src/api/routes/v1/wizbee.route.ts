import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import { ROLES } from '../../../config/constants.config.js';
import { KyselyServer } from '../../../servers/kysely.server.js';
import {
  cancelChatRuns,
  cancelWizBeeRun,
  runningRequestId,
} from '../../../services/wizbee.run.service.js';
import { mapToolError } from '../../adapters/tool_error.adapter.js';
import WizBeeController from '../../controllers/wizbee.controller.js';
import { Guard } from '../../hooks/guard.hook.js';
import {
  deleteChat,
  getChat,
  listChats,
} from '../../modules/wizbee_chat.module.js';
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
  wizBeeChatDeleteResponse,
  wizBeeChatListResponse,
  wizBeeChatParams,
  wizBeeChatResponse,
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

  /** The saved chats of the account in the active company, newest first. */
  server.get(
    '/chats',
    {
      preHandler: Guard.authorize([ROLES.admin, ROLES.user]),
      schema: { response: { 200: wizBeeChatListResponse } },
    },
    async (request) =>
      await listChats(KyselyServer.getInstance().db, {
        beeId: request.session.user.bee_id,
        companyId: request.session.user.user_id,
      }),
  );

  server.get(
    '/chats/:chatId',
    {
      preHandler: Guard.authorize([ROLES.admin, ROLES.user]),
      schema: {
        params: wizBeeChatParams,
        response: { 200: wizBeeChatResponse },
      },
    },
    async (request) => {
      const beeId = request.session.user.bee_id;
      const { chatId } = request.params;
      // Before the chat: an answer that ends in between is then in the chat,
      // or the client reads the chat again.
      const requestId = runningRequestId(beeId, chatId);
      const chat = await getChat(
        KyselyServer.getInstance().db,
        { beeId, companyId: request.session.user.user_id },
        chatId,
      );
      return { ...chat, runningRequestId: requestId };
    },
  );

  server.delete(
    '/chats/:chatId',
    {
      preHandler: Guard.authorize([ROLES.admin, ROLES.user]),
      schema: {
        params: wizBeeChatParams,
        response: { 200: wizBeeChatDeleteResponse },
      },
    },
    async (request) => {
      const beeId = request.session.user.bee_id;
      const { chatId } = request.params;
      // First: a waiting question would create the chat again.
      cancelChatRuns(beeId, chatId);
      return {
        deleted: await deleteChat(
          KyselyServer.getInstance().db,
          { beeId, companyId: request.session.user.user_id },
          chatId,
        ),
      };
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
