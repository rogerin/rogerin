import assert from 'node:assert/strict';
import test from 'node:test';
import { getStats } from './github.mjs';

const options = { now: new Date('2026-12-13T00:01:00Z'), token: 'test' };

function calendar() {
  // O GitHub pode devolver dias adicionais nas bordas.
  return Array.from({ length: 366 }, (_, i) => ({
    date: new Date(Date.UTC(2025, 11, 13 + i)).toISOString().slice(0, 10),
    contributionCount: i % 8,
  })).reverse();
}

function page(contributionDays, hasNextPage = false) {
  const user = {
    repositories: {
      totalCount: 2,
      nodes: [{ primaryLanguage: hasNextPage ? { name: 'Python' } : null, stargazerCount: 4, forkCount: 1 }],
      pageInfo: { hasNextPage, endCursor: 'abc' },
    },
  };
  if (contributionDays) {
    user.contributionsCollection = { contributionCalendar: { weeks: [{ contributionDays }] } };
  }
  return Response.json({ data: { user } });
}

test('52 semanas completas em UTC, duas páginas de repositórios e uma só leitura do calendário', async () => {
  const calls = [];
  const stats = await getStats({ ...options, request: async (_, { body }) => {
    const { variables } = JSON.parse(body);
    calls.push(variables);
    return variables.first ? page(calendar(), true) : page();
  } });
  assert.deepEqual(calls[0], {
    from: '2025-12-14T00:00:00Z', to: '2026-12-12T23:59:59Z', cursor: null, first: true,
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].cursor, 'abc');
  assert.equal(stats.days.length, 364);
  assert.deepEqual(stats.days[0], { date: '2025-12-14', count: 1 });
  assert.deepEqual(stats.days.at(-1), { date: '2026-12-12', count: 4 });
  assert.deepEqual(stats.languages, { Python: 1, 'Sem linguagem': 1 });
  assert.deepEqual([stats.repos, stats.stars, stats.forks], [2, 8, 2]);
});

test('recusa dados parciais ou inválidos em vez de publicar zeros', async () => {
  const invalid = change => {
    const days = calendar();
    change(days);
    return getStats({ ...options, request: async () => page(days) });
  };
  await assert.rejects(invalid(days => days.splice(4, 1)), /incompleto/);
  await assert.rejects(invalid(days => days.push(days[4])), /duplicado/);
  await assert.rejects(invalid(days => { days[4].date = '2026-02-29'; }), /Data inválida/);
  await assert.rejects(invalid(days => { days[4].contributionCount = -1; }), /Contagem inválida/);
  await assert.rejects(invalid(() => {}), /Lista de repositórios incompleta/);
  await assert.rejects(getStats({ ...options, request: async () => Response.json({ errors: [{}] }) }), /GraphQL/);
});
