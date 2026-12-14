import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { getStats } from './github.mjs';
import { activity, languages, dateBR, fmt } from './charts.mjs';

const stats = await getStats();
const graph = activity(stats.days);
const stack = languages(stats);
const modelURL = 'https://github.com/rogerin/rogerin/blob/master/assets/atividade.stl';

const periods = [];
for (let i = 0; i < stats.days.length; i += 91) {
  const days = stats.days.slice(i, i + 91);
  const count = days.reduce((sum, day) => sum + day.count, 0);
  periods.push(`| ${dateBR(days[0].date)} a ${dateBR(days.at(-1).date)} | ${fmt(count)} |`);
}

let readme = await readFile('readme.md', 'utf8');
function replaceSection(name, content) {
  const start = `<!-- ${name}:start -->`;
  const end = `<!-- ${name}:end -->`;
  const [before, rest] = readme.split(start);
  assert(rest && readme.split(start).length === 2 && !before.includes(end) && rest.split(end).length === 2, `Marcadores inválidos para ${name}`);
  readme = before + start + '\n\n' + content + '\n\n' + end + rest.split(end)[1];
}

replaceSection('activity', `[![${graph.title}. Abrir o modelo interativo em 3D.](./assets/atividade.svg)](${modelURL})

**${graph.title}.** [Gire e amplie o gráfico em 3D](${modelURL}) para explorar a atividade de cada dia.

<details>
<summary><strong>Ver os números por período e como foram calculados</strong></summary>

| Período de 13 semanas | Contribuições |
| --- | ---: |
${periods.join('\n')}

Cada coluna representa um dia do [calendário do GitHub](https://github.com/rogerin?tab=overview) nas últimas 52 semanas completas, de domingo a sábado. A altura segue uma escala logarítmica para manter visíveis os dias de menor atividade. A contagem pode incluir automações e contribuições privadas anonimizadas.

Acompanho o impacto dos projetos separadamente, pelo tempo que a equipe economiza e pelo retrabalho que consegue evitar.

</details>`);

replaceSection('languages', `<a href="https://github.com/rogerin?tab=repositories">
  <picture>
    <source media="(max-width: 640px)" srcset="./assets/linguagens-mobile.svg">
    <img src="./assets/linguagens.svg" width="100%" alt="${stack.title.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')}">
  </picture>
</a>

<sub>O gráfico conta cada repositório público próprio uma vez, pela linguagem principal identificada pelo GitHub. Exclui os forks que criei. [Como os gráficos são gerados](https://github.com/rogerin/rogerin/tree/master/scripts)</sub>`);

await writeFile('assets/atividade.stl', graph.stl);
await writeFile('assets/atividade.svg', graph.svg);
await writeFile('assets/linguagens.svg', stack.svg);
await writeFile('assets/linguagens-mobile.svg', stack.mobile);
await writeFile('readme.md', readme);
console.log(graph.title, stack.title);
