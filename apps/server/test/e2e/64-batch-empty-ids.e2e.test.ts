/**
 * Routes that take an id array in the body reject an empty array with 400.
 * Before, many of them built `WHERE id IN ()` and returned 500. The test reads
 * the routes from the OpenAPI specification, so new routes are covered too.
 */
import { beforeAll, describe, expect, it } from 'vitest';

import type { TestAgent } from '../utils.js';
import { createAuthenticatedAgent, doRequest } from '../utils.js';

/** Id arrays that may be empty on purpose. */
const OPTIONAL_ID_ARRAYS = new Set(['POST /v1/wax/operations hive_ids']);

interface IdArrayRoute {
  method: string;
  path: string;
  field: string;
  minItems: number | undefined;
}

function findIdArrayRoutes(spec: any): IdArrayRoute[] {
  const routes: IdArrayRoute[] = [];
  for (const [path, operations] of Object.entries<any>(spec.paths)) {
    for (const [method, operation] of Object.entries<any>(operations)) {
      const schema =
        operation.requestBody?.content?.['application/json']?.schema;
      for (const [field, property] of Object.entries<any>(
        schema?.properties ?? {},
      )) {
        if (!/(^|_)ids$/.test(field) || property.type !== 'array') continue;
        // An empty tag_ids removes all tags of the record.
        if (field === 'tag_ids') continue;
        const route = `${method.toUpperCase()} ${path} ${field}`;
        if (OPTIONAL_ID_ARRAYS.has(route)) continue;
        routes.push({ method, path, field, minItems: property.minItems });
      }
    }
  }
  return routes;
}

describe('empty id arrays', () => {
  let agent: TestAgent;
  let routes: IdArrayRoute[];

  beforeAll(async () => {
    agent = await createAuthenticatedAgent();
    const spec = await doRequest(
      agent,
      'get',
      '/api/v1/openapi.json',
      null,
      null,
      null,
    );
    expect(spec.statusCode).toEqual(200);
    routes = findIdArrayRoutes(spec.body);
  });

  it('finds the batch routes in the specification', () => {
    expect(routes.length).toBeGreaterThan(70);
    expect(routes).toContainEqual(
      expect.objectContaining({ path: '/v1/charge/batchGet', field: 'ids' }),
    );
    expect(routes).toContainEqual(
      expect.objectContaining({ path: '/v1/feed/', field: 'hive_ids' }),
    );
  });

  it('documents at least one id in the specification', () => {
    const withoutMin = routes
      .filter((r) => r.minItems !== 1)
      .map((r) => `${r.method} ${r.path} ${r.field}`);
    expect(withoutMin).toEqual([]);
  });

  it('400 - rejects an empty id array on every route', async () => {
    const failures: string[] = [];
    for (const route of routes) {
      const url = `/api${route.path}`.replace(/\{(\w+)\}/g, (_match, name) =>
        name === 'table' ? 'charge_types' : '1',
      );
      const res = await doRequest(agent, route.method, url, null, null, {
        [route.field]: [],
      });
      const idsIssue = (res.body?.issues ?? []).some(
        (issue: any) =>
          issue.instancePath === `/${route.field}` &&
          issue.keyword === 'too_small',
      );
      if (res.statusCode !== 400 || !idsIssue) {
        failures.push(
          `${route.method.toUpperCase()} ${route.path} ${route.field}: ${res.statusCode}`,
        );
      }
    }
    expect(failures).toEqual([]);
  });
});
