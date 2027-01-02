import { Dropbox, DropboxAuth } from 'dropbox';
import httpErrors from 'http-errors';
import { dropboxClientId, dropboxClientSecret, frontend, } from '../../config/environment.config.js';
import { deleteDropboxTokens, getDropboxTokens, saveDropboxTokens, updateDropboxTokens, } from '../modules/dropbox.module.js';
import { dropboxTokenResultSchema } from '../schemas/dropbox.schema.js';
const config = {
    clientId: dropboxClientId,
    clientSecret: dropboxClientSecret,
};
const redirect = `${frontend}/setting/dropbox`;
export async function getDropboxAuthorizationUrl() {
    const dbx = new DropboxAuth(config);
    const url = await dbx.getAuthenticationUrl(redirect, undefined, 'code', 'offline', undefined, 'none', false);
    return { url };
}
export async function authorizeDropbox(db, companyId, code) {
    const dbx = new DropboxAuth(config);
    const token = await dbx.getAccessTokenFromCode(redirect, code);
    const result = dropboxTokenResultSchema.parse(token.result);
    await saveDropboxTokens(db, companyId, {
        accessToken: result.access_token,
        refreshToken: result.refresh_token,
    });
    return { token: result.access_token };
}
export async function getDropboxToken(db, companyId) {
    const tokens = await getDropboxTokens(db, companyId);
    if (!tokens)
        return {};
    const dbx = new DropboxAuth({
        ...config,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
    });
    await dbx.checkAndRefreshAccessToken();
    const accessToken = dbx.getAccessToken();
    if (tokens.accessToken !== accessToken) {
        await updateDropboxTokens(db, companyId, {
            accessToken,
            refreshToken: dbx.getRefreshToken(),
        });
    }
    return { token: accessToken };
}
export async function disconnectDropbox(db, companyId) {
    const tokens = await getDropboxTokens(db, companyId);
    if (!tokens)
        throw httpErrors.NotFound('Dropbox token not found');
    const dbx = new Dropbox({ ...config, refreshToken: tokens.refreshToken });
    await dbx.authTokenRevoke();
    return deleteDropboxTokens(db, companyId);
}
