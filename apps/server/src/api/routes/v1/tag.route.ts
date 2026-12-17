import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { ROLES } from '../../../config/constants.config.js';
import { KyselyServer } from '../../../servers/kysely.server.js';
import { Guard } from '../../hooks/guard.hook.js';
import {
  createTag,
  deleteTags,
  getTagsByIds,
  listTags,
  updateTags,
  updateTagStatus,
} from '../../modules/tag.module.js';
import {
  tagCreateBodySchema,
  tagIdsBodySchema,
  tagListQuerySchema,
  tagListResponseSchema,
  tagPatchBodySchema,
  tagResponseSchema,
  tagStatusBodySchema,
} from '../../schemas/tag.schema.js';

export default function routes(
  instance: FastifyInstance,
  _options: unknown,
  done: () => void,
) {
  const server = instance.withTypeProvider<ZodTypeProvider>();
  const db = KyselyServer.getInstance().db;

  server.get(
    '/',
    {
      schema: {
        querystring: tagListQuerySchema,
        response: { 200: tagListResponseSchema },
      },
      preHandler: Guard.authorize([ROLES.read, ROLES.admin, ROLES.user]),
    },
    async (request) =>
      listTags(db, request.session.user.user_id, request.query),
  );

  server.post(
    '/',
    {
      schema: {
        body: tagCreateBodySchema,
        response: { 200: tagResponseSchema },
      },
      preHandler: Guard.authorize([ROLES.admin]),
    },
    async (request) =>
      createTag(db, request.session.user.user_id, request.body),
  );

  server.patch(
    '/',
    {
      schema: {
        body: tagPatchBodySchema,
        response: { 200: z.number() },
      },
      preHandler: Guard.authorize([ROLES.admin]),
    },
    async (request) =>
      updateTags(
        db,
        request.session.user.user_id,
        request.body.ids,
        request.body.data,
      ),
  );

  server.patch(
    '/status',
    {
      schema: {
        body: tagStatusBodySchema,
        response: { 200: z.number() },
      },
      preHandler: Guard.authorize([ROLES.admin]),
    },
    async (request) =>
      updateTagStatus(
        db,
        request.session.user.user_id,
        request.body.ids,
        request.body.status,
      ),
  );

  server.patch(
    '/batchDelete',
    {
      schema: {
        body: tagIdsBodySchema,
        response: { 200: z.number() },
      },
      preHandler: Guard.authorize([ROLES.admin]),
    },
    async (request) =>
      deleteTags(db, request.session.user.user_id, request.body.ids),
  );

  server.post(
    '/batchGet',
    {
      schema: {
        body: tagIdsBodySchema,
        response: { 200: tagListResponseSchema },
      },
      preHandler: Guard.authorize([ROLES.read, ROLES.admin, ROLES.user]),
    },
    async (request) =>
      getTagsByIds(db, request.session.user.user_id, request.body.ids),
  );

  done();
}
