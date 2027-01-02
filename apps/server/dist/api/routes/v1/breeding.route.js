import { ROLES } from '../../../config/constants.config.js';
import { KyselyServer } from '../../../servers/kysely.server.js';
import { Guard } from '../../hooks/guard.hook.js';
import { listBreedingExport } from '../../modules/breeding.module.js';
import { breedingExportQuerySchema, breedingExportResponseSchema, } from '../../schemas/breeding.schema.js';
/** Performance test of the breeding mode. */
export default function routes(instance, _options, done) {
    const server = instance.withTypeProvider();
    const db = KyselyServer.getInstance().db;
    server.get('/export', {
        schema: {
            querystring: breedingExportQuerySchema,
            response: { 200: breedingExportResponseSchema },
        },
        preHandler: Guard.authorize([ROLES.read, ROLES.admin, ROLES.user]),
    }, (req) => listBreedingExport(db, req.session.user.user_id, req.query));
    done();
}
