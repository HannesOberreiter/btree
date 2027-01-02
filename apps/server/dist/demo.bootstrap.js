import process from 'node:process';
import { rebuildDemo } from './api/modules/demo.module.js';
import { KyselyServer } from './servers/kysely.server.js';
import { Logger } from './services/logger.service.js';
// Rebuilds the demo companies. Optional argument: the date of "today" as
// YYYY-MM-DD, which sets the years of the demo data.
const today = process.argv[2];
const database = KyselyServer.getInstance();
const logger = Logger.getInstance();
try {
    if (today !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(today))
        throw new Error('The date must have the format YYYY-MM-DD');
    const results = await rebuildDemo(database.db, today);
    console.log(JSON.stringify(results, null, 2));
}
catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
}
finally {
    await database.stop();
    logger.close();
}
