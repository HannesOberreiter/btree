/** Normalize the text and cursor forms handled by Redis consumers. */
export function redisValueToString(value) {
    return typeof value === 'string' ? value : value.toString();
}
