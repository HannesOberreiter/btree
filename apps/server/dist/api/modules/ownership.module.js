import httpErrors from 'http-errors';
const ownedReferenceTables = {
    apiary: 'apiaries',
    chargeType: 'charge_types',
    checkupType: 'checkup_types',
    feedType: 'feed_types',
    harvestType: 'harvest_types',
    hive: 'hives',
    hiveSource: 'hive_sources',
    hiveType: 'hive_types',
    scale: 'scales',
    treatmentDisease: 'treatment_diseases',
    treatmentType: 'treatment_types',
    treatmentVet: 'treatment_vets',
    waxOriginType: 'wax_origin_types',
    waxProduct: 'wax_products',
};
async function requireOwnership(db, reference, id, companyId) {
    const row = await db
        .selectFrom(ownedReferenceTables[reference])
        .select('id')
        .where('id', '=', id)
        .where('user_id', '=', companyId)
        .executeTakeFirst();
    if (!row)
        throw httpErrors.NotFound();
}
export function requireApiaryOwnership(db, id, companyId) {
    return requireOwnership(db, 'apiary', id, companyId);
}
export function requireChargeTypeOwnership(db, id, companyId) {
    return requireOwnership(db, 'chargeType', id, companyId);
}
export function requireCheckupTypeOwnership(db, id, companyId) {
    return requireOwnership(db, 'checkupType', id, companyId);
}
export function requireFeedTypeOwnership(db, id, companyId) {
    return requireOwnership(db, 'feedType', id, companyId);
}
export function requireHarvestTypeOwnership(db, id, companyId) {
    return requireOwnership(db, 'harvestType', id, companyId);
}
export function requireHiveOwnership(db, id, companyId) {
    return requireOwnership(db, 'hive', id, companyId);
}
export function requireHiveSourceOwnership(db, id, companyId) {
    return requireOwnership(db, 'hiveSource', id, companyId);
}
export function requireHiveTypeOwnership(db, id, companyId) {
    return requireOwnership(db, 'hiveType', id, companyId);
}
export function requireScaleOwnership(db, id, companyId) {
    return requireOwnership(db, 'scale', id, companyId);
}
export function requireTreatmentDiseaseOwnership(db, id, companyId) {
    return requireOwnership(db, 'treatmentDisease', id, companyId);
}
export function requireTreatmentTypeOwnership(db, id, companyId) {
    return requireOwnership(db, 'treatmentType', id, companyId);
}
export function requireTreatmentVetOwnership(db, id, companyId) {
    return requireOwnership(db, 'treatmentVet', id, companyId);
}
export function requireWaxOriginTypeOwnership(db, id, companyId) {
    return requireOwnership(db, 'waxOriginType', id, companyId);
}
export function requireWaxProductOwnership(db, id, companyId) {
    return requireOwnership(db, 'waxProduct', id, companyId);
}
