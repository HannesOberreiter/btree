import { createHash } from 'node:crypto';
import process from 'node:process';
import { pino, stdSerializers } from 'pino';
import { ENVIRONMENT } from '../config/constants.config.js';
import { env } from '../config/environment.config.js';
const LOG_LEVELS = new Set([
    'fatal',
    'error',
    'warn',
    'info',
    'debug',
    'trace',
]);
function getLogLevel() {
    const configuredLevel = process.env.LOG_LEVEL;
    if (configuredLevel && LOG_LEVELS.has(configuredLevel)) {
        return configuredLevel;
    }
    return env === ENVIRONMENT.development ? 'debug' : 'info';
}
// API keys in the URLs of /external/ical/:source/:api,
// /external/scale/:ident/:api and /external/ttn/:api.
const API_KEY_URL_PATTERN = /(\/external\/(?:(?:ical|scale)\/[^/?#]+|ttn)\/)([^/?#]+)/;
export function redactApiKeyFromUrl(url) {
    return url.replace(API_KEY_URL_PATTERN, (_match, prefix, apiKey) => {
        const fingerprint = createHash('sha256')
            .update(apiKey)
            .digest('hex')
            .slice(0, 12);
        return `${prefix}[key:${fingerprint}]`;
    });
}
export class Logger {
    static instance;
    pino;
    static getInstance() {
        if (!this.instance) {
            this.instance = new this();
        }
        return this.instance;
    }
    constructor() {
        this.pino = pino({
            level: getLogLevel(),
            base: {
                service: process.env.SERVICE_NAME ?? 'btree-server',
                environment: env,
                version: process.env.SERVICE_VERSION ?? 'unknown',
            },
            timestamp: pino.stdTimeFunctions.isoTime,
            formatters: {
                level: (label) => {
                    return { level: label };
                },
            },
            redact: {
                paths: [
                    'req.headers.authorization',
                    'req.headers.cookie',
                    'req.headers["set-cookie"]',
                    'res.headers["set-cookie"]',
                    'authorization',
                    'cookie',
                    'password',
                    'token',
                    'accessToken',
                    'refreshToken',
                    'body.password',
                    'body.token',
                    'body.accessToken',
                    'body.refreshToken',
                ],
                censor: '[REDACTED]',
            },
            serializers: {
                err: stdSerializers.err,
                error: stdSerializers.err,
                req(request) {
                    return {
                        id: request.id,
                        method: request.method,
                        url: redactApiKeyFromUrl(request.url),
                    };
                },
                res(response) {
                    return {
                        statusCode: response.statusCode,
                    };
                },
            },
        });
    }
    /**
     * @description Do log action
     * @param {string} level
     * @param {string} message
     * @param {object} scope
     */
    log(level, message, scope) {
        try {
            this.pino[level](scope, message);
        }
        catch (error) {
            console.error(error);
            throw new Error('Error in logger service');
        }
    }
    /** Flush pending logs during graceful shutdown. */
    close() {
        this.pino.flush();
    }
}
