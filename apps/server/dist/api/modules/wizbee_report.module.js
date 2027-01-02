import { sql } from 'kysely';
function table(title, head, rows) {
    const line = (cells) => `| ${cells.join(' | ')} |`;
    const body = rows.length
        ? [line(head), line(head.map(() => '---')), ...rows.map(line)].join('\n')
        : 'No data.';
    return `## ${title}\n\n${body}\n`;
}
const percent = (part, total) => total ? `${Math.round((part / total) * 100)}%` : '-';
/**
 * WizBee usage of one month as Markdown.
 *
 * @param month - `YYYY-MM`
 */
export async function createWizBeeReport(db, month, options) {
    const from = sql `${`${month}-01`}`;
    const to = sql `DATE_ADD(${`${month}-01`}, INTERVAL 1 MONTH)`;
    const rows = (await db
        .selectFrom('wizbee_daily_stats')
        .select(['metric', 'topic', 'language', 'detail'])
        .select((eb) => eb.fn.sum('total').as('total'))
        .where('day', '>=', from)
        .where('day', '<', to)
        .groupBy(['metric', 'topic', 'language', 'detail'])
        .execute()).map((row) => ({ ...row, total: Number(row.total) }));
    const count = (filter) => rows.filter(filter).reduce((sum, row) => sum + row.total, 0);
    const by = (key, metric) => [...new Set(rows.filter((r) => r.metric === metric).map((r) => r[key]))]
        .map((value) => ({
        value,
        total: count((r) => r.metric === metric && r[key] === value),
    }))
        .sort((a, b) => b.total - a.total);
    const answers = by('topic', 'answer').map(({ value, total }) => {
        const of = (metric, details) => count((r) => r.metric === metric &&
            r.topic === value &&
            (!details || details.includes(r.detail)));
        // Stop is a choice of the user, so it is no failure.
        const failed = total - of('answer', ['ok', 'stopped']);
        return [
            value,
            total,
            percent(failed, total),
            percent(of('answer', ['stopped']), total),
            of('tool_error'),
            of('docs_missing'),
            of('feedback', ['up']),
            of('feedback', ['down']),
        ];
    });
    const chats = db
        .selectFrom('wizbee_feedback')
        .where('created_at', '>=', from)
        .where('created_at', '<', to);
    const parts = [
        `# WizBee ${month}\n`,
        table('Topics', [
            'Topic',
            'Answers',
            'Failed',
            'Stopped',
            'Tool errors',
            'Nothing in the docs',
            'Thumbs up',
            'Thumbs down',
        ], answers),
        ...[
            ['Results', 'answer', 'detail'],
            ['Languages', 'answer', 'language'],
            ['Tool errors', 'tool_error', 'detail'],
        ].map(([title, metric, key]) => table(title, [title, 'Total'], by(key, metric)
            .slice(0, 20)
            .map(({ value, total }) => [value, total]))),
    ];
    if (!options.withChats) {
        const { total } = await chats
            .select((eb) => eb.fn.countAll().as('total'))
            .executeTakeFirstOrThrow();
        parts.push(`## Chats sent by users\n\n${Number(total)} (show: --chats)\n`);
        return parts.join('\n');
    }
    const sent = await chats
        .select(['id', 'topic', 'language', 'comment', 'messages'])
        .orderBy('id')
        .execute();
    parts.push(`## Chats sent by users\n\n${sent.length}\n`);
    for (const chat of sent) {
        const messages = typeof chat.messages === 'string'
            ? JSON.parse(chat.messages)
            : chat.messages;
        parts.push(`### Chat ${chat.id} (${chat.topic}, ${chat.language})\n\nComment: ${chat.comment ?? '-'}\n`, ...messages.map(({ role, content }) => `**${role}:** ${content}\n`));
    }
    return parts.join('\n');
}
