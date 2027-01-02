import process from 'node:process';
import dayjs from 'dayjs';
import { createWizBeeReport } from './api/modules/wizbee_report.module.js';
import { KyselyServer } from './servers/kysely.server.js';
/**
 * Print the WizBee usage of a month as Markdown.
 *
 *   node dist/wizbee-report.bootstrap.js [YYYY-MM] [--chats]
 *
 * Without a month: the last complete month. `--chats` adds the chats that
 * users sent, they can contain personal data.
 */
const args = process.argv.slice(2);
const month = args.find((arg) => !arg.startsWith('--')) ??
    dayjs().subtract(1, 'month').format('YYYY-MM');
const database = KyselyServer.getInstance();
try {
    if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)) {
        throw new Error(`Not a month: ${month}. Use YYYY-MM.`);
    }
    process.stdout.write(await createWizBeeReport(database.db, month, {
        withChats: args.includes('--chats'),
    }));
}
catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
}
finally {
    await database.stop();
}
