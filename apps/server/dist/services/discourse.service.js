import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';
import querystring from 'node:querystring';
/***
 * @description  Helper class for disourse SSO service
 * @see https://github.com/ArmedGuy/discourse_sso_node
 */
export class DiscourseSSO {
    secret;
    constructor(secret) {
        this.secret = secret;
    }
    getHmac() {
        return crypto.createHmac('sha256', this.secret);
    }
    validate(payload, sig) {
        const hmac = this.getHmac();
        hmac.update(querystring.unescape(payload));
        if (hmac.digest('hex') === sig) {
            return true;
        }
        else {
            return false;
        }
    }
    getNonce(payload) {
        const q = querystring.parse(Buffer.from(querystring.unescape(payload), 'base64').toString());
        if ('nonce' in q) {
            return q.nonce;
        }
        else {
            throw new Error('Missing Nonce in payload!');
        }
    }
    buildLoginString(params) {
        if (!('external_id' in params)) {
            throw new Error("Missing required parameter 'external_id'");
        }
        if (!('nonce' in params)) {
            throw new Error("Missing required parameter 'nonce'");
        }
        if (!('email' in params)) {
            throw new Error("Missing required parameter 'email'");
        }
        const payload = Buffer.from(querystring.stringify(params), 'utf8').toString('base64');
        const hmac = this.getHmac();
        hmac.update(payload);
        return querystring.stringify({
            sso: payload,
            sig: hmac.digest('hex'),
        });
    }
}
