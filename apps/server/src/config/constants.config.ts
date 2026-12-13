/**
 * @description Define application environments
 */
export const ENVIRONMENT = {
  development: 'development',
  staging: 'staging',
  production: 'production',
  test: 'test',
  ci: 'ci',
} as const;

/**
 * @description ICal endpoint sources /external/ical/:source/:api
 */
export const SOURCE = {
  checkup: 'checkup',
  treatment: 'treatment',
  feed: 'feed',
  harvest: 'harvest',
  movedate: 'movedate',
  rearing: 'rearing',
  scale_data: 'scale_data',
  todo: 'todo',
} as const;

/**
 * @description Dropdown / Option tables available for Endpoint /option/:table
 */
export const OPTION = {
  charge_types: 'charge_types',
  hive_sources: 'hive_sources',
  hive_types: 'hive_types',
  feed_types: 'feed_types',
  harvest_types: 'harvest_types',
  checkup_types: 'checkup_types',
  queen_matings: 'queen_matings',
  queen_races: 'queen_races',
  treatment_diseases: 'treatment_diseases',
  treatment_types: 'treatment_types',
  treatment_vets: 'treatment_vets',
  wax_products: 'wax_products',
  wax_origin_types: 'wax_origin_types',
} as const;

/**
 * @description Define supported roles
 */
export const ROLES = {
  admin: 1,
  user: 2,
  read: 3,
  ghost: 4,
} as const;

/**
 * Accounts of the demo companies, see `demo.module.ts`. The owner is the
 * admin of the demo company, the viewer has the rank read-only. Nobody can
 * add these accounts to another company.
 */
export const DEMO_ACCOUNTS = {
  de: { owner: 'demo+de@btree.at', viewer: 'demo+viewer-de@btree.at' },
  en: { owner: 'demo+en@btree.at', viewer: 'demo+viewer-en@btree.at' },
} as const;
/**
 * Account of the App Store review: a member with the rank user of the demo
 * company of the language. App Review gets its login with the password from
 * "Forgot password".
 */
export const DEMO_REVIEW_ACCOUNT = {
  email: 'demo+ios@btree.at',
  language: 'en',
} as const;
export const DEMO_EMAILS: readonly string[] = [
  ...Object.values(DEMO_ACCOUNTS).flatMap((account) => [
    account.owner,
    account.viewer,
  ]),
  DEMO_REVIEW_ACCOUNT.email,
];
/**
 * Every session of a viewer account is a demo session, also after a normal
 * login. See `demo.hook.ts`.
 */
export const DEMO_VIEWER_EMAILS: readonly string[] = Object.values(
  DEMO_ACCOUNTS,
).map((account) => account.viewer);
/** Lifetime of a demo session without requests: 1 day. */
export const DEMO_SESSION_MS = 1000 * 60 * 60 * 24;
