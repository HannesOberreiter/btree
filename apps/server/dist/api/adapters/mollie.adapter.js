import httpErrors from 'http-errors';
import { Client } from 'mollie-api-typescript';
import { ClientError } from 'mollie-api-typescript/models/errors';
import { env, frontend, mollieApiKey, serverLocation, url, } from '../../config/environment.config.js';
if (!mollieApiKey)
    throw new Error('MOLLIE_API_KEY must be configured');
const mollieClient = new Client({
    security: { apiKey: mollieApiKey },
});
async function callMollie(operation) {
    try {
        return await operation;
    }
    catch (error) {
        if (error instanceof ClientError && error.statusCode < 400) {
            const badGateway = httpErrors.BadGateway('Mollie returned an invalid response');
            badGateway.cause = error;
            throw badGateway;
        }
        throw error;
    }
}
/**
 * @dev Local testing only works with tools like ngrok or localtunnel. ngrok http http://localhost:8101
 */
export function createOrder(user_id, bee_id, amount, quantity) {
    const tunnel = env === 'development' ? 'https://b110-89-144-218-103.ngrok-free.app' : url;
    return callMollie(mollieClient.payments.create({
        paymentRequest: {
            amount: {
                currency: 'EUR',
                value: (amount * quantity).toFixed(2),
            },
            description: `b.tree Beekeeping Application Premium`,
            redirectUrl: `${frontend}/premium?server=${serverLocation}&mollie=true`,
            cancelUrl: `${frontend}/premium?server=${serverLocation}&cancel=true`,
            webhookUrl: `${tunnel}/api/v1/external/mollie/webhook`,
            metadata: {
                user_id,
                bee_id,
                quantity,
                server: serverLocation,
            },
        },
    }));
}
export function getPayment(paymentId) {
    return callMollie(mollieClient.payments.get({ paymentId }));
}
