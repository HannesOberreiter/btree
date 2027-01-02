import httpErrors from 'http-errors';
import { OPTION, SOURCE } from '../../config/constants.config.js';
import { KyselyServer } from '../../servers/kysely.server.js';
import { isPremium } from '../modules/premium.module.js';
export class Validator {
    static handleOption = (req, _reply, done) => {
        const params = req.params;
        if (!(params.table in OPTION)) {
            throw httpErrors.NotFound(`Unknown option table '${params.table}'. Valid tables: ${Object.keys(OPTION).join(', ')}`);
        }
        done();
    };
    static handleSource = (req, _reply, done) => {
        const params = req.params;
        if (!(params.source in SOURCE)) {
            throw httpErrors.NotFound(`Unknown source '${params.source}'. Valid sources: ${Object.keys(SOURCE).join(', ')}`);
        }
        done();
    };
    static isPremium = async (req, _reply) => {
        if (!req.session.user) {
            throw httpErrors.Unauthorized('Not authenticated');
        }
        const premium = await isPremium(req.session.user.user_id, KyselyServer.getInstance().db).catch((_err) => {
            throw httpErrors.PaymentRequired('Could not verify premium status');
        });
        if (!premium) {
            throw httpErrors.PaymentRequired('This endpoint requires an active premium subscription');
        }
    };
}
