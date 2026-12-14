import { BoxGeometry, Group, Mesh, OrthographicCamera, Vector3 } from 'three';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';

export const fmt = value => value.toLocaleString('pt-BR');
export const dateBR = iso => iso.split('-').reverse().join('/');
const months = 'jan fev mar abr mai jun jul ago set out nov dez'.split(' ');
const month = iso => months[Number(iso.slice(5, 7)) - 1];
const xml = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function svg(height, title, body, style = '', width = 1120) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title">
<title id="title">${xml(title)}</title>
<style>text{font-family:Inter,Arial,sans-serif;font-variant-numeric:tabular-nums}
.num{font-family:Poppins,Inter,Arial,sans-serif;font-weight:650;letter-spacing:-1.5px}
${style}</style>
<rect width="${width}" height="${height}" rx="22" fill="#0E002A"/>
${body}
</svg>\n`;
}

function label(x, y, value, size, fill = '#FFFFFF', attrs = '') {
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${attrs}>${xml(value)}</text>`;
}

// Faces esquerda, frontal e superior. A altura usa a mesma escala na projeção e no STL.
const colors = [
  ['#20133C', '#302454', '#44356c'], ['#35206E', '#50329e', '#8d70e8'],
  ['#373595', '#5055c4', '#848bff'], ['#1b499f', '#2564c4', '#56adff'],
  ['#087aa4', '#009dc4', '#00DEFE'], ['#991178', '#de22ab', '#ff89df'],
];

export function activity(days) {
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const peak = Math.max(1, ...days.map(d => d.count));
  const camera = new OrthographicCamera(-28, 28, 12, -12, 1, 200);
  camera.up.set(0, 0, 1);
  camera.position.set(-13, -80, 67);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const project = v => {
    const { x, y } = v.project(camera);
    return [Math.round(560 + 560 * x), Math.round(322 - 240 * y)];
  };
  const model = new Group();
  const cube = new BoxGeometry();
  function block(x, y, z, w, d, h, level) {
    const mesh = new Mesh(cube);
    mesh.position.set(x, y, z + h / 2);
    mesh.scale.set(w, d, h);
    model.add(mesh);
    mesh.updateMatrixWorld();
    const corners = [];
    for (const k of [-.5, .5]) {
      for (const [i, j] of [[-.5,-.5], [.5,-.5], [.5,.5], [-.5,.5]]) {
        corners.push(project(mesh.localToWorld(new Vector3(i, j, k))));
      }
    }
    return [[3,0,4,7], [0,1,5,4], [4,5,6,7]].map((face, i) =>
      `<path fill="${colors[level][i]}" d="M${face.map(idx => corners[idx].join(',')).join(' ')}Z"/>`
    ).join('');
  }

  let body = label(46, 80, fmt(total), 62, '#FFFFFF', 'class="num"');
  body += label(48, 118, 'contribuições em 52 semanas', 27, '#00DEFE');
  body += label(48, 155, `${dateBR(days[0].date)} a ${dateBR(days.at(-1).date)}`, 23, '#DEE1EA');
  body += `<g transform="translate(833 40)" fill="none" stroke="#00DEFE" stroke-width="2.5" stroke-linejoin="round">
<rect x="0" width="240" height="57" rx="28.5" fill="#20133C"/>
<path d="M23 22l12-7 12 7v14l-12 7-12-7zM23 22l12 7 12-7M35 29v14"/>
<path d="M199 36l15-15m-14 0h14v14" stroke-linecap="round"/>
${label(61, 36, 'Abrir em 3D', 22, '#FFFFFF', 'stroke="none" font-weight="600"')}</g>\n`;
  body += block(0, 0, -.38, 52.45, 7.45, .38, 0);
  // Do fundo para a frente. Cada coluna do calendário vai de domingo a sábado.
  for (let week = 51; week >= 0; week--) {
    body += `<g class="week" style="animation-delay:${week * 35}ms">\n`;
    for (let weekday = 0; weekday < 7; weekday++) {
      const value = days[week * 7 + weekday].count;
      const relative = Math.log1p(value) / Math.log1p(peak);
      const level = value === 0 ? 0 : Math.ceil(relative * 5);
      body += block(week - 25.5, 3 - weekday, 0, .86, .86, .09 + relative * 7.35, level) + '\n';
    }
    body += '</g>\n';
    if (week % 4 === 0) {
      const first = days[7 * week].date;
      const [x, y] = project(new Vector3(week - 25.5, -4, -.38));
      body += label(x, y + 25, `${first.slice(8)} ${month(first)}`, 19, '#dedaf0', 'text-anchor="middle"');
    }
  }
  body += label(48, 494, 'Contribuições por dia · escala logarítmica', 21, '#DEE1EA');
  body += label(772, 494, 'Menos', 20, '#DEE1EA');
  colors.forEach((c, i) => {
    body += `<rect x="${846 + i * 27}" y="476" width="20" height="20" rx="4" fill="${c[2]}"/>`;
  });
  body += label(1018, 494, 'Mais', 20, '#DEE1EA');
  const animation = `@media(prefers-reduced-motion:no-preference){
.week{animation:scan 1.1s ease-in-out 1}
@keyframes scan{0%,100%{opacity:1}40%{opacity:.58}}}`;
  model.scale.setScalar(3);
  model.updateMatrixWorld();
  const binary = new STLExporter().parse(model, { binary: true });
  const title = `${fmt(total)} contribuições de ${dateBR(days[0].date)} a ${dateBR(days.at(-1).date)}`;
  return { svg: svg(530, title, body, animation), stl: Buffer.from(binary.buffer), title };
}

export function languages({ repos, stars, forks, languages }) {
  const entries = Object.entries(languages).sort(([a, x], [b, y]) => y - x || a.localeCompare(b, 'pt'));
  const rows = entries.filter(([key]) => key !== 'Sem linguagem').slice(0, 4);
  const other = repos - rows.reduce((sum, [, n]) => sum + n, 0);
  if (other > 0) rows.push(['Demais repositórios', other]);
  const title = `${fmt(repos)} repositórios públicos próprios, ${fmt(stars)} estrelas e ${fmt(forks)} forks recebidos`;
  let body = '';
  let compact = '';
  const metrics = [[repos, 'repositórios próprios'], [stars, 'estrelas'], [forks, 'forks recebidos']];
  metrics.forEach(([value, caption], i) => {
    const x = [48, 475, 805][i];
    const center = [132, 342, 535][i];
    compact += label(center, 71, fmt(value), 47, '#FFFFFF', 'class="num" text-anchor="middle"');
    compact += label(center, 110, ['repositórios', 'estrelas', 'forks'][i], 24, '#00DEFE', 'text-anchor="middle"');
    body += label(x, 78, fmt(value), 55, '#FFFFFF', 'class="num"');
    body += label(x, 116, caption, 26, '#00DEFE');
    if (i > 0) body += `<path d="M${x-55} 43v74" stroke="#51456e" stroke-width="2"/>`;
  });
  body += '<path d="M48 151H1072" stroke="#51456e" stroke-width="2"/>';
  body += label(48, 198, 'Linguagem principal', 25, '#FFFFFF', 'font-weight="600"');
  body += label(1072, 198, 'Repositórios', 23, '#DEE1EA', 'text-anchor="end"');
  compact += label(29, 173, 'Linguagem principal', 26, '#FFFFFF', 'font-weight="600"');
  const max = Math.max(1, ...rows.map(([, v]) => v));
  for (const [i, [name, value]] of rows.entries()) {
    const y = 244 + i * 45;
    const color = ['#00DEFE', '#56adff', '#848bff', '#ff89df', '#8a7da9'][i];
    const line = 226 + i * 58;
    compact += label(29, line, i === 4 ? 'Demais' : name, 25);
    compact += `<rect x="209" y="${line - 18}" width="327" height="17" rx="8" fill="#302454"/>
<rect x="209" y="${line - 18}" width="${(327*value/max).toFixed(1)}" height="17" rx="8" fill="${color}"/>`;
    compact += label(606, line, fmt(value), 25, '#FFFFFF', 'text-anchor="end"');
    body += label(48, y, name, 24, '#F6F7FB');
    body += `<rect x="316" y="${y-17}" width="666" height="16" rx="8" fill="#302454"/>
<rect x="316" y="${y-17}" width="${(666*value/max).toFixed(1)}" height="16" rx="8" fill="${color}"/>`;
    body += label(1072, y, fmt(value), 25, '#FFFFFF', 'text-anchor="end" font-weight="600"');
  }
  const alt = title + '. ' + rows.map(([name, n]) => name + ' (' + n + ')').join(', ');
  return {
    svg: svg(245 + rows.length * 45, alt, body),
    mobile: svg(219 + rows.length * 58, alt, compact, '', 640),
    title: alt,
  };
}
