import { createClient } from 'redis';
import { ENVIRONMENT } from '../config/constants.config.js';
import { env, redisConfig } from '../config/environment.config.js';
import { Logger } from '../services/logger.service.js';
/**
 * @description Connection to redis docker instance
 */
export class RedisServer {
    logger = Logger.getInstance();
    static client;
    async start() {
        try {
            RedisServer.client = createClient({
                socket: {
                    port: redisConfig.port,
                    host: redisConfig.host,
                },
                name: 'btreeSession',
                ...(redisConfig.password && {
                    username: redisConfig.user,
                    password: redisConfig.password,
                }),
            });
            RedisServer.client.on('error', (error) => {
                this.logger.log('error', `Redis connection error : ${error.message}`, {
                    label: 'Redis',
                });
            });
            await RedisServer.client.connect();
            if (env !== ENVIRONMENT.test) {
                this.logger.log('debug', `Connection to redis (session) server established on port ${redisConfig.port} (${env})`, { label: 'Redis' });
            }
        }
        catch (error) {
            this.logger.log('error', `Redis connection error : ${error.message}`, {
                label: 'Redis',
            });
        }
    }
    async stop() {
        try {
            if (!RedisServer.client?.isOpen) {
                return;
            }
            this.logger.log('debug', 'Closing redis connection', {});
            await RedisServer.client.quit();
            this.logger.log('debug', 'Closed redis connection', {});
        }
        catch (error) {
            this.logger.log('error', `Redis closing error: ${error instanceof Error ? error.message : String(error)}`, {});
        }
    }
}
