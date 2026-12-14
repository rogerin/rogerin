import assert from 'node:assert/strict';
import test from 'node:test';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { activity, languages } from './charts.mjs';

test('52 semanas, 364 colunas e uma base, mesmo quando o calendário está vazio', () => {
  const days = Array.from({ length: 364 }, (_, i) => ({
    date: new Date(Date.UTC(2025, 11, 14 + i)).toISOString().slice(0, 10), count: 0,
  }));
  const empty = activity(days);
  assert.doesNotMatch(empty.svg, /NaN|undefined|Infinity/);
  days[5].count = 1234;
  const { svg, stl, title } = activity(days);
  assert.equal(title, '1.234 contribuições de 14/12/2025 a 12/12/2026');
  assert.equal(svg.match(/class="week"/g).length, 52);
  assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
  const mesh = new STLLoader().parse(stl.buffer);
  assert.equal(mesh.getAttribute('position').count, 365 * 12 * 3);
  mesh.computeBoundingBox();
  assert(mesh.boundingBox.min.z < 0 && mesh.boundingBox.max.z > 20);
});

test('gráficos móvel e desktop usam a mesma base e escapam os nomes das linguagens', () => {
  const { svg, mobile, title } = languages({
    repos: 17, stars: 7, forks: 6,
    languages: { 'A&B': 5, B: 3, C: 2, D: 2, E: 1, 'Sem linguagem': 4 },
  });
  assert.match(title, /Demais repositórios \(5\)/);
  for (const chart of [svg, mobile]) {
    assert.match(chart, /A&amp;B/);
    assert.doesNotMatch(chart, /NaN|undefined|Infinity/);
  }
});
