import { ResponseSerializationError } from 'fastify-type-provider-zod';
import { safeEncode } from 'zod/v4/core';
export function parseResponse(schema, value, request) {
    // safeEncode validates the unknown response despite requiring a typed input.
    const result = safeEncode(schema, value);
    if (!result.success) {
        throw new ResponseSerializationError(request.method, request.routeOptions.url ?? request.url, { cause: result.error });
    }
    return result.data;
}
