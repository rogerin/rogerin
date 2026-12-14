import assert from 'node:assert/strict';

const DAY = 86_400_000;
const DAYS = 52 * 7;
const iso = time => new Date(time).toISOString().slice(0, 10);

const query = `
  query Profile($from: DateTime!, $to: DateTime!, $cursor: String, $first: Boolean!) {
    user(login: "rogerin") {
      contributionsCollection(from: $from, to: $to) @include(if: $first) {
        contributionCalendar { weeks { contributionDays { date contributionCount } } }
      }
      repositories(first: 100, after: $cursor, privacy: PUBLIC, ownerAffiliations: [OWNER], isFork: false) {
        totalCount
        pageInfo { hasNextPage endCursor }
        nodes { stargazerCount forkCount primaryLanguage { name } }
      }
    }
  }`;

function count(value) {
  assert(Number.isSafeInteger(value) && value >= 0, 'Contagem inválida na API do GitHub');
  return value;
}

function calendarDays(weeks, start) {
  const dates = new Map();
  for (const { contributionDays } of weeks) {
    for (const { date, contributionCount } of contributionDays) {
      const time = Date.parse(date);
      assert(Number.isFinite(time) && iso(time) === date, 'Data inválida no calendário');
      if (time < start || time >= start + DAYS * DAY) continue;
      assert(!dates.has(date), 'Dia duplicado no calendário');
      dates.set(date, count(contributionCount));
    }
  }
  assert.equal(dates.size, DAYS, 'Calendário de contribuições incompleto');
  return Array.from({ length: DAYS }, (_, i) => {
    const date = iso(start + i * DAY);
    return { date, count: dates.get(date) };
  });
}

export async function getStats({ now = new Date(), token = process.env.GH_TOKEN, request = fetch } = {}) {
  assert(token, 'Defina GH_TOKEN para consultar o GitHub');
  // O domingo atual é o limite exclusivo, mesmo quando a coleta roda no sábado.
  const end = Date.parse(iso(now)) - now.getUTCDay() * DAY;
  const start = end - DAYS * DAY;
  const from = iso(start) + 'T00:00:00Z';
  const to = iso(end - DAY) + 'T23:59:59Z';
  const languages = new Map();
  let days, total;
  let repos = 0, stars = 0, forks = 0, cursor = null;
  do {
    const response = await request('https://api.github.com/graphql', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { from, to, cursor, first: !cursor } }),
      signal: AbortSignal.timeout(30_000),
    });
    assert(response.ok, `GitHub respondeu HTTP ${response.status}`);
    const { data, errors } = await response.json();
    assert(!errors?.length && data?.user, 'Resposta GraphQL incompleta');
    const { contributionsCollection, repositories } = data.user;
    if (!cursor) {
      days = calendarDays(contributionsCollection.contributionCalendar.weeks, start);
      total = count(repositories.totalCount);
    }
    assert.equal(repositories.totalCount, total, 'O conjunto de repositórios mudou durante a coleta');
    for (const repo of repositories.nodes) {
      const language = repo.primaryLanguage === null ? 'Sem linguagem' : repo.primaryLanguage.name;
      assert(typeof language === 'string' && language.trim(), 'Linguagem inválida');
      languages.set(language, (languages.get(language) ?? 0) + 1);
      stars += count(repo.stargazerCount);
      forks += count(repo.forkCount);
      repos++;
    }
    const { hasNextPage, endCursor } = repositories.pageInfo;
    if (!hasNextPage) break;
    assert(endCursor && cursor !== endCursor && repositories.nodes.length && repos < total, 'Paginação inválida');
    cursor = endCursor;
  } while (cursor);
  assert.equal(repos, total, 'Lista de repositórios incompleta');
  return { days, repos, stars, forks, languages: Object.fromEntries(languages) };
}
