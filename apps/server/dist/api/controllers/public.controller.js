import { KyselyServer } from '../../servers/kysely.server.js';
import { countObservationsByTaxa, listObservationsByYear, listRecentObservations, mapPublicTaxa, } from '../modules/observation.module.js';
export default class PublicController {
    static async getPestObservationsRecent(req) {
        const taxa = mapPublicTaxa(req.params.taxa);
        return listRecentObservations(KyselyServer.getInstance().db, taxa);
    }
    static async getPestObservationsYear(req) {
        const taxa = mapPublicTaxa(req.params.taxa);
        const { year } = req.params;
        return listObservationsByYear(KyselyServer.getInstance().db, taxa, year);
    }
    static async getPestObservationsStats(req) {
        const taxa = mapPublicTaxa(req.params.taxa);
        return countObservationsByTaxa(KyselyServer.getInstance().db, taxa);
    }
}
