import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import queryString from 'query-string';
export class AppleAuthentication {
    _config;
    _customConfig;
    _state;
    _tokenGenerator;
    constructor(config, privateKey, customConfig) {
        this._config = config;
        this._customConfig = customConfig;
        this._state = '';
        this._tokenGenerator = new AppleClientSecret(this._config, privateKey);
        this.loginURL = this.loginURL.bind(this);
    }
    /**
     * Return the state for the OAuth 2 process
     * @returns state – The state bytes in hex format
     */
    get state() {
        return this._state;
    }
    loginURL() {
        this._state = crypto.randomBytes(5).toString('hex');
        return `https://appleid.apple.com/auth/authorize?${queryString.stringify({
            response_type: 'code id_token',
            client_id: this._config.client_id,
            redirect_uri: this._config.redirect_uri,
            state: this._state,
            scope: this._config.scope,
            response_mode: 'form_post',
        })}`;
    }
    /**
     * Get the access token from the server based on the grant code
     * @param code - Authorization code
     * @returns Access Token object
     */
    async accessToken(code) {
        try {
            const token = await this._tokenGenerator.generate();
            const payload = {
                grant_type: 'authorization_code',
                code,
                redirect_uri: this._config.redirect_uri,
                client_id: this._config.client_id,
                client_secret: token,
            };
            if (this._customConfig?.debug) {
                console.log('Apple token request payload:', {
                    ...payload,
                    client_secret: '[REDACTED]',
                    code: `${code.substring(0, 20)}...`,
                });
            }
            const response = await fetch('https://appleid.apple.com/auth/token', {
                method: 'POST',
                headers: { 'content-type': 'application/x-www-form-urlencoded' },
                body: queryString.stringify(payload),
            });
            const responseData = await response.json();
            if (this._customConfig?.debug) {
                console.log('Apple token response:', {
                    status: response.status,
                    statusText: response.statusText,
                    data: responseData,
                });
            }
            if (!response.ok) {
                const errorDetails = responseData?.error_description ||
                    responseData?.error ||
                    'Unknown error';
                const errorCode = responseData?.error || 'unknown_error';
                throw new Error(`Apple token request failed (${response.status}): ${errorCode} - ${errorDetails}`);
            }
            // Check if Apple returned an error in the response body (sometimes they return 200 with error)
            if (responseData.error) {
                throw new Error(`Apple OAuth error: ${responseData.error} - ${responseData.error_description || 'No description'}`);
            }
            return responseData;
        }
        catch (error) {
            if (this._customConfig?.debug) {
                console.error('Apple accessToken error details:', {
                    error: error.message,
                    code: code ? `${code.substring(0, 20)}...` : 'undefined',
                    config: {
                        client_id: this._config.client_id,
                        redirect_uri: this._config.redirect_uri,
                        team_id: this._config.team_id,
                        key_id: this._config.key_id,
                    },
                });
            }
            throw error;
        }
    }
    /**
     * Get the access token from the server based on the refresh token
     * @param refreshToken - Refresh token
     * @returns Access Token object
     */
    async refreshToken(refreshToken) {
        try {
            const token = await this._tokenGenerator.generate();
            const payload = {
                grant_type: 'refresh_token',
                refresh_token: refreshToken,
                redirect_uri: this._config.redirect_uri,
                client_id: this._config.client_id,
                client_secret: token,
            };
            const response = await fetch('https://appleid.apple.com/auth/token', {
                method: 'POST',
                headers: { 'content-type': 'application/x-www-form-urlencoded' },
                body: queryString.stringify(payload),
            });
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return await response.json();
        }
        catch (error) {
            if (this._customConfig?.debug) {
                console.error(error);
                throw new Error(`AppleAuth Error - An error occurred while getting response from Apple's servers: ${error} - ${error?.response?.data?.error_description}`);
            }
            throw new Error(`AppleAuth Error - An error occurred while getting response from Apple's servers: ${error}`);
        }
    }
    async revokeToken(unique_id) {
        try {
            const token = await this._tokenGenerator.generate();
            const payload = {
                token: unique_id,
                redirect_uri: this._config.redirect_uri,
                client_id: this._config.client_id,
                client_secret: token,
                token_type_hint: 'access_token',
            };
            const response = await fetch('https://appleid.apple.com/auth/revoke', {
                method: 'POST',
                headers: { 'content-type': 'application/x-www-form-urlencoded' },
                body: queryString.stringify(payload),
            });
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return await response.json();
        }
        catch (error) {
            if (this._customConfig?.debug) {
                console.error(error);
                throw new Error(`AppleAuth Error - An error occurred while getting response from Apple's servers: ${error} - ${error?.response?.data?.error_description}`);
            }
            throw new Error(`AppleAuth Error - An error occurred while getting response from Apple's servers: ${error}`);
        }
    }
}
export class AppleClientSecret {
    _config;
    _privateKey;
    constructor(config, privateKey) {
        this._config = config;
        this._privateKey = privateKey;
        this.generate = this.generate.bind(this);
        this._generateToken = this._generateToken.bind(this);
    }
    async _generateToken(clientId, teamId, privateKey, exp, keyid) {
        return new Promise((resolve, reject) => {
            jwt.sign({
                iss: teamId,
                iat: Math.floor(Date.now() / 1000),
                exp,
                aud: 'https://appleid.apple.com',
                sub: clientId,
            }, privateKey, {
                algorithm: 'ES256',
                keyid,
            }, (err, token) => {
                if (err) {
                    reject(new Error(`AppleAuth Error - Error occurred while signing: ${err}`));
                    return;
                }
                resolve(token);
            });
        });
    }
    /**
     * Reads the private key file and generates the client secret
     * @returns The generated client secret
     */
    async generate() {
        const exp = Math.floor(Date.now() / 1000) + 86400 * 180; // Make it expire within 6 months
        return this._generateToken(this._config.client_id, this._config.team_id, this._privateKey, exp, this._config.key_id);
    }
}
