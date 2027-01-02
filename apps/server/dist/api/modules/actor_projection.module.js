import { sql } from 'kysely';
export function actorProjection(tableAlias, outputAlias = tableAlias === 'creators'
    ? 'creator'
    : tableAlias === 'editors'
        ? 'editor'
        : tableAlias) {
    return sql `
    CASE WHEN ${sql.ref(`${tableAlias}.id`)} IS NOT NULL THEN JSON_OBJECT(
      'id', ${sql.ref(`${tableAlias}.id`)},
      'email', ${sql.ref(`${tableAlias}.email`)},
      'username', ${sql.ref(`${tableAlias}.username`)}
    ) ELSE NULL END
  `.as(outputAlias);
}
