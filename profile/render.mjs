import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as si from 'simple-icons';

const cfg = JSON.parse(await readFile('profile/config.json', 'utf8'));
const FONT = await readFile('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2');

/* ---------- data ---------- */
let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function sampleData() {
  const days = Array.from({ length: 365 }, (_, i) => {
    const level = rand() < 0.35 ? 0 : 1 + Math.floor(rand() ** 2 * 4);
    return { date: new Date(Date.now() - (364 - i) * 864e5).toISOString().slice(0, 10), level, count: level * 2 };
  });
  return { days, total: days.reduce((a, d) => a + d.count, 0), commits: 420, prs: 36, issues: 12, stars: 8, repos: 24, followers: 15,
    languages: { TypeScript: 46, JavaScript: 28, CSS: 14, HTML: 8, Python: 4 } };
}
const real = existsSync('profile/data/github.json');
const data = real ? JSON.parse(await readFile('profile/data/github.json', 'utf8')) : sampleData();

/* ---------- colours ---------- */
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const base = cfg.colors;

/* ---------- helpers ---------- */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(w, h) * .22}" fill="${fill}" ${extra}/>`;
const d = s => `style="animation-delay:${s.toFixed(2)}s"`;
const cut = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
const fmt = n => n.toLocaleString('en-US');

async function card(w, h, c, body, { sample = false, css = '', loop = 12 } = {}) {
  let glyphs = '';
  const label = sample && !real ? `<text x="${w - 20}" y="${h - 14}" text-anchor="end" font-size="13" fill="${c.sub}">Sample data</text>` : '';
  const inner = body + label;
  for (const m of inner.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g))
    glyphs += m[1].replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const font = (await subsetFont(FONT, glyphs || ' ', { targetFormat: 'woff2' })).toString('base64');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<style>@font-face{font-family:JBM;src:url(data:font/woff2;base64,${font}) format("woff2")}
text{font-family:JBM,monospace}
.p,.f,.t{transform-box:fill-box;transform-origin:center;animation:${loop}s ease-out infinite both}
.p{animation-name:pop}.f{animation-name:flip}.t{animation-name:drop}
@keyframes pop{0%{opacity:0;transform:scale(.2)}4%{opacity:1;transform:scale(1.12)}6%,92%{opacity:1;transform:none}96%,100%{opacity:0;transform:scale(.6)}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}5%,92%{opacity:1;transform:none}96%,100%{opacity:0;transform:scaleX(0)}}
@keyframes drop{0%{opacity:0;transform:translateY(-60px)}5%{opacity:1;transform:translateY(3px)}7%,92%{opacity:1;transform:none}96%,100%{opacity:0;transform:none}}
${css}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="${c.card}" stroke="${c.border}" stroke-width="2"/>
${inner}</svg>`;
}
const text = (x, y, s, size, fill, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${esc(s)}</text>`;

/* ---------- icons ---------- */
const norm = s => s.toLowerCase().replace(/\+/g, 'plus').replace(/\./g, 'dot').replace(/#/g, 'sharp').replace(/[^a-z0-9]/g, '');
const alias = { html: 'html5', tailwind: 'tailwindcss', postgres: 'postgresql', threedotjs: 'threedotjs' };
const all = Object.values(si);
function icon(name, x, y, size, fill) {
  const k = alias[norm(name)] ?? norm(name);
  const hit = all.find(i => i.slug === k || norm(i.title) === k);
  const s = size / 24;
  const line = { linkedin: 'M4 4h16v16H4zM8 11v6M8 7v.5M12 17v-6M12 13c1-3 5-3 5 0v4', email: 'M3 5h18v14H3zM3 6l9 7 9-7' }[k] ?? 'M8 6l-5 6 5 6M16 6l5 6-5 6';
  return `<g transform="translate(${x} ${y}) scale(${s})">${hit ? `<path d="${hit.path}" fill="${fill}"/>` : `<path d="${line}" fill="none" stroke="${fill}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`}</g>`;
}

/* ---------- photo ---------- */
async function face() {
  if (!existsSync(cfg.photo)) return null;
  let img = sharp(cfg.photo).rotate();
  if (cfg.photoCrop) { // {x,y,size} as fractions of width/height/width
    const buf = await img.toBuffer(), m = await sharp(buf).metadata(), s = Math.round(cfg.photoCrop.size * m.width);
    img = sharp(buf).extract({ left: Math.round(cfg.photoCrop.x * m.width), top: Math.round(cfg.photoCrop.y * m.height), width: s, height: s });
  }
  const px = await img.ensureAlpha().resize(40, 40, { fit: 'cover', position: sharp.strategy.attention }).toColourspace('srgb').ensureAlpha().raw().toBuffer();
  const at = (x, y) => [0, 1, 2].map(i => px[(y * 40 + x) * 4 + i]);
  const corners = [at(0, 0), at(39, 0), at(1, 1), at(38, 1)];
  const bg = [0, 1, 2].map(i => corners.reduce((a, p) => a + p[i], 0) / 4);
  const alpha = (x, y) => px[(y * 40 + x) * 4 + 3];
  const cutout = alpha(0, 0) < 128 && alpha(39, 0) < 128; // transparent background
  const cells = [];
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
    const p = at(x, y);
    if (cutout ? alpha(x, y) >= 128 : Math.hypot(...p.map((v, i) => v - bg[i])) > cfg.backgroundTolerance) cells.push({ x, y, l: .299 * p[0] + .587 * p[1] + .114 * p[2] });
  }
  const sorted = cells.map(q => q.l).sort((a, b) => a - b);
  for (const q of cells) q.rank = sorted.indexOf(q.l) / Math.max(1, sorted.length - 1);
  return cells;
}
const photo = await face();

/* ---------- cards ---------- */
const GLYPH = Object.fromEntries(('A:0E11111F111111 B:1E11111E11111E C:0E11101010110E D:1E11111111111E E:1F10101E10101F F:1F10101E101010 G:0E11101713110F H:1111111F111111 I:0E04040404040E J:0702020202120C K:11121418141211 L:1010101010101F M:111B1515111111 N:11111915131111 O:0E11111111110E P:1E11111E101010 Q:0E11111115120D R:1E11111E141211 S:0F10100E01011E T:1F040404040404 U:1111111111110E V:11111111110A04 W:1111111515150A X:11110A040A1111 Y:11110A04040404 Z:1F01020408101F ' +
  '0:0E11131519110E 1:040C040404040E 2:0E11010204081F 3:1F02040201110E 4:02060A121F0202 5:1F101E0101110E 6:0608101E11110E 7:1F010204080808 8:0E11110E11110E 9:0E11110F01020C -:0000001F000000 .:00000000000C0C')
  .split(' ').map(e => [e[0], e.slice(2).match(/../g).map(h => parseInt(h, 16))]));

function header(c, mode) {
  let b = '';
  const shades = Array.from({ length: 7 }, (_, i) => { const t = i / 6 * 4, k = Math.min(3, Math.floor(t)); return mix(c.ramp[k], c.ramp[k + 1], t - k); }).map((s, i) => i ? s : mix(c.ramp[0], c.ramp[1], .5));
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) b += rect(30 + x * 9, 30 + y * 9, 8, 8, c.ramp[0]);
  // without a photo, a plain head-and-shoulders placeholder
  const cells = photo ?? Array.from({ length: 1600 }, (_, i) => ({ x: i % 40, y: Math.floor(i / 40) }))
    .filter(({ x, y }) => Math.hypot(x - 19.5, y - 15) < 9 || Math.hypot((x - 19.5) / 1.5, y - 40) < 13).map(q => ({ ...q, rank: .5 }));
  for (const q of cells) {
    const v = photo ? (mode === 'light' ? 1 - q.rank : q.rank) : .5;
    b += rect(30 + q.x * 9, 30 + q.y * 9, 8, 8, shades[Math.round(v * 6)], `class="p" ${d((q.x + q.y) * .025)}`);
  }
  const name = [...cfg.name.toUpperCase()].filter(ch => ch === ' ' || GLYPH[ch]).slice(0, 8);
  const cols = 51, rows = 11, x0 = 448, y0 = 80, off = Math.floor((cols - (name.length * 6 - 1)) / 2);
  seed = 11;
  for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++)
    b += rect(x0 + x * 15, y0 + y * 15, 12, 12, c.ramp[rand() < .6 ? 0 : rand() < .8 ? 1 : 2], 'class="g" opacity=".45"');
  let lit = '', clip = '';
  name.forEach((ch, n) => GLYPH[ch]?.forEach((bits, row) => {
    for (let col = 0; col < 5; col++) if (bits & (16 >> col)) {
      const gx = off + n * 6 + col, x = x0 + gx * 15, y = y0 + (row + 2) * 15;
      lit += rect(x, y, 12, 12, c.ramp[3], `class="p" ${d(.8 + gx * .06)}`);
      clip += rect(x, y, 12, 12, '#000');
    }
  }));
  b += lit + `<defs><clipPath id="n">${clip}</clipPath><linearGradient id="s"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".65"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
<g clip-path="url(#n)"><rect class="s" x="${x0 - 160}" y="${y0}" width="150" height="165" fill="url(#s)"/></g>`;
  b += text(x0, 300, cut(cfg.role, 58), 22, c.text) + text(x0, 338, cfg.location, 18, c.sub);
  return card(1280, 420, c, b, { css: '.s{animation:sweep 12s linear infinite}@keyframes sweep{0%,40%{transform:translateX(0)}65%,100%{transform:translateX(960px)}}.g{animation:noise 12s infinite}@keyframes noise{0%,8%{opacity:1}30%,92%{opacity:.45}100%{opacity:1}}' });
}

function about(c) {
  const n = cfg.about.length, h = 100 + n * 52;
  let b = text(32, 44, '$ git log --graph --oneline', 18, c.sub);
  b += `<path class="l" d="M45 84V${84 + (n - 1) * 52}" pathLength="1" stroke="${c.ramp[2]}" stroke-width="4" stroke-dasharray="1"/>`;
  cfg.about.forEach((e, i) => {
    const y = 90 + i * 52, hash = createHash('sha1').update(e.message).digest('hex').slice(0, 7), head = i === 0 ? '(HEAD -> main) ' : '';
    b += `<g class="p" ${d(.3 + i * .5)}>` + rect(37, y - 14, 16, 16, c.ramp[i ? 2 : 3]) + text(76, y, hash, 18, c.ramp[3]) +
      (head ? text(176, y, head, 18, c.ramp[4]) : '') + text(head ? 342 : 176, y, cut(e.message, head ? 66 : 82), 18, c.text) +
      text(1248, y, e.date, 16, c.sub, 'text-anchor="end"') + '</g>';
  });
  return card(1280, h, c, b, { css: '.l{animation:draw 12s linear infinite both}@keyframes draw{0%{stroke-dashoffset:1;opacity:1}20%,92%{stroke-dashoffset:0;opacity:1}96%,100%{stroke-dashoffset:0;opacity:0}}' });
}

function stack(c) {
  const list = cfg.stack.slice(0, 16);
  let b = '';
  list.forEach((s, i) => {
    const x = 24 + (i % 8) * 155, y = 24 + Math.floor(i / 8) * 155;
    b += `<g class="f" ${d(i * .15)}>` + rect(x, y, 147, 147, c.ramp[0], 'style="rx:16px"') + icon(s, x + 49, y + 30, 50, c.text) + text(x + 73.5, y + 120, cut(s, 13), 16, c.text, 'text-anchor="middle"') + '</g>';
  });
  return card(1280, 40 + Math.ceil(list.length / 8) * 155, c, b);
}

function stats(c) {
  let b = text(28, 42, 'GitHub stats', 22, c.text) + text(602, 42, `${fmt(data.followers)} followers`, 15, c.sub, 'text-anchor="end"');
  [['Commits', data.commits], ['PRs', data.prs], ['Issues', data.issues], ['Stars', data.stars], ['Repos', data.repos]].forEach(([label, v], i) => {
    const x = 45 + i * 115, blocks = v ? Math.min(10, Math.max(1, Math.round(Math.log10(v + 1) * 3))) : 0;
    for (let k = 0; k < blocks; k++) b += rect(x, 320 - k * 23, 80, 19, c.ramp[Math.min(4, 1 + Math.floor(k / 3))], `class="t" ${d(i * .3 + k * .12)}`);
    b += text(x + 40, 320 - blocks * 23 + 12, fmt(v), 20, c.text, `text-anchor="middle" class="p" ${d(i * .3 + blocks * .12 + .3)}`) + text(x + 40, 364, label, 15, c.sub, 'text-anchor="middle"');
  });
  b += text(28, 394, 'commits, PRs, issues: last 12 months', 12, c.sub);
  return card(630, 410, c, b, { sample: true });
}

function langs(c) {
  const sum = Object.values(data.languages).reduce((a, v) => a + v, 0);
  const sorted = Object.entries(data.languages).sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 5), rest = sorted.slice(5).reduce((a, e) => a + e[1], 0);
  if (rest) top.push(['Other', rest]);
  const parts = top.map(([name, v]) => ({ name, raw: v / sum * 100, n: Math.floor(v / sum * 100) }));
  let left = sum ? 100 - parts.reduce((a, p) => a + p.n, 0) : 0;
  for (const p of [...parts].sort((a, b) => (b.raw % 1) - (a.raw % 1))) if (left-- > 0) p.n++;
  const colors = [c.ramp[3], c.ramp[4], c.ramp[2], c.ramp[1], c.sub, c.border];
  const cells = parts.flatMap((p, i) => Array(p.n).fill(colors[i]));
  let b = text(28, 42, 'Languages', 22, c.text);
  for (let i = 0; i < 100; i++) {
    const x = 28 + (i % 10) * 31, y = 66 + Math.floor(i / 10) * 31;
    b += rect(x, y, 27, 27, c.ramp[0]) + (cells[i] ? rect(x, y, 27, 27, cells[i], `class="p" ${d(i * .035)}`) : '');
  }
  parts.forEach((p, i) => { b += rect(372, 84 + i * 44, 16, 16, colors[i]) + text(398, 98 + i * 44, cut(p.name, 12), 16, c.text) + text(602, 98 + i * 44, `${p.raw.toFixed(p.raw < 10 ? 1 : 0)}%`, 16, c.sub, 'text-anchor="end"'); });
  if (!sum) b += text(372, 98, 'No code yet', 16, c.sub);
  return card(630, 410, c, b, { sample: true });
}

function streaks() {
  let run = [], best = [];
  for (const day of data.days) { run = day.count ? [...run, day] : []; if (run.length > best.length) best = run; }
  const days = [...data.days];
  if (days.length && !days.at(-1).count) days.pop(); // today is not over yet
  const cur = [];
  while (days.length && days.at(-1).count) cur.unshift(days.pop());
  return { best, cur };
}

function streak(c) {
  const { best, cur } = streaks(), set = new Set(best.map(x => x.date));
  const offset = new Date(data.days[0].date).getUTCDay(), step = Math.min(.25, 4 / Math.max(1, best.length));
  let b = text(30, 44, 'Contributions in the last year', 22, c.text), n = 0;
  data.days.forEach((day, i) => {
    const k = i + offset, week = Math.floor(k / 7), x = 30 + week * 18, y = 72 + (k % 7) * 18;
    b += rect(x, y, 15, 15, c.ramp[day.level], `class="p" ${d(week * .035)}`);
    if (set.has(day.date)) b += rect(x + 1, y + 1, 13, 13, 'none', `stroke="${c.text}" stroke-width="2" class="p" ${d(2.5 + n++ * step)}`);
  });
  const range = a => a.length ? `${a[0].date} to ${a.at(-1).date}` : 'none yet';
  [['Total contributions', fmt(data.total), `${data.days[0].date} to ${data.days.at(-1).date}`], ['Current streak', `${cur.length} days`, range(cur)], ['Longest streak', `${best.length} days`, range(best)]]
    .forEach(([label, v, when], i) => { b += text(1012, 48 + i * 72, label, 14, c.sub) + text(1012, 76 + i * 72, v, 26, c.text) + text(1012, 96 + i * 72, when, 11, c.sub); });
  return card(1280, 276, c, b, { sample: true, loop: 14, css: '.p{animation-duration:14s}' });
}

function awards(c) {
  const list = cfg.achievements ?? [];
  let b = text(32, 46, 'Achievements', 24, c.text);
  list.forEach((s, i) => { const y = 88 + i * 36; b += rect(32, y - 13, 15, 15, c.ramp[4 - (i % 3)], `class="p" ${d(i * .4)}`) + `<g class="p" ${d(.2 + i * .4)}>` + text(62, y, cut(s, 100), 18, c.text) + '</g>'; });
  return card(1280, 66 + list.length * 36, c, b);
}

const heading = c => {
  let b = '';
  for (let i = 0; i < 4; i++) b += rect(30 + (i % 2) * 18, 28 + Math.floor(i / 2) * 18, 15, 15, c.ramp[i + 1], `class="p" ${d(i * .2)}`);
  return card(1280, 88, c, b + text(84, 54, 'Projects', 28, c.text));
};

function project(c, p) {
  const lines = [''];
  for (const w of p.description.split(' ')) {
    if ((lines.at(-1) + ' ' + w).trim().length > 52) lines.push(w);
    else lines[lines.length - 1] = (lines.at(-1) + ' ' + w).trim();
  }
  if (lines.length > 3) lines.splice(2, lines.length, cut(lines.slice(2).join(' '), 52));
  let b = '';
  for (let i = 0; i < 8; i++) b += rect(596 - i * 17, 26, 13, 13, c.ramp[4 - Math.floor(i / 2)], `class="p" ${d(i * .12)}`);
  b += text(28, 46, cut(p.name, 26), 24, c.text);
  lines.forEach((l, i) => { b += text(28, 88 + i * 24, l, 16, c.sub); });
  b += rect(28, 184, 14, 14, c.ramp[3], `class="p" ${d(1)}`) + text(50, 196, p.language, 15, c.text);
  let x = 602;
  for (const t of p.tags.slice(0, 3).reverse()) {
    const w = t.length * 8.4 + 20; x -= w;
    b += `<g class="p" ${d(1.2)}>` + rect(x, 177, w, 28, c.ramp[0]) + text(x + 10, 196, t, 14, c.text) + '</g>';
    x -= 8;
  }
  return card(630, 224, c, b);
}

function link(c, key, label) {
  let b = icon(key, 62, 29, 32, c.ramp[3]) + text(110, 52, label, 20, c.text);
  for (let i = 0; i < 4; i++) b += rect(260, 16 + i * 16, 10, 10, c.ramp[i + 1], `class="p" ${d(i * .25)}`);
  return card(300, 90, c, b);
}

function footer(c) {
  let b = text(32, 48, '$ git push origin main', 20, c.text);
  for (let i = 0; i < 64; i++) b += rect(32 + i * 19, 70, 15, 15, c.ramp[0]) + rect(32 + i * 19, 70, 15, 15, c.ramp[1 + Math.floor(i / 16)], `class="p" ${d(.5 + i * .06)}`);
  b += text(32, 122, 'Everything up-to-date', 18, c.sub, `class="p" ${d(4.6)}`);
  return card(1280, 146, c, b);
}

/* ---------- write ---------- */
await mkdir('profile/cards', { recursive: true });
const LINKS = [['instagram', 'Instagram'], ['github', 'GitHub'], ['linkedin', 'LinkedIn'], ['email', 'Email']].filter(([k]) => cfg.links[k]);
for (const [mode, c] of Object.entries(base)) {
  const out = { header: header(c, mode), about: about(c), stack: stack(c), stats: stats(c), languages: langs(c), streak: streak(c), achievements: awards(c), projects: heading(c), footer: footer(c) };
  cfg.projects.slice(0, 4).forEach((p, i) => { out[`project-${i + 1}`] = project(c, p); });
  for (const [k, l] of LINKS) out[`link-${k}`] = link(c, k, l);
  for (const [k, svg] of Object.entries(out)) await writeFile(`profile/cards/${k}-${mode}.svg`, await svg);
}
const pic = (n, alt, w) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${n}-dark.svg"><img src="profile/cards/${n}-light.svg" width="${w}" alt="${esc(alt)}"></picture>`;
const a = (url, inner) => `<a href="${esc(url)}">${inner}</a>`;
const row = items => `<p align="center">\n${items.join('\n')}\n</p>`;
const projects = cfg.projects.slice(0, 4).map((p, i) => a(p.link, pic(`project-${i + 1}`, `${p.name}: ${p.description}`, '49%')));
const { best, cur } = streaks();
await writeFile('README.md', [
  row([pic('header', `${cfg.name}, ${cfg.role}, ${cfg.location}`, '100%')]),
  row([pic('about', cfg.about.map(e => `${e.message} (${e.date})`).join('; '), '100%')]),
  row([pic('stack', `Stack: ${cfg.stack.join(', ')}`, '100%')]),
  row([pic('stats', `${real ? '' : 'Sample data. '}${data.commits} commits, ${data.prs} pull requests, ${data.issues} issues, ${data.stars} stars, ${data.repos} repos`, '49%'),
    pic('languages', `${real ? '' : 'Sample data. '}Languages: ${Object.keys(data.languages).slice(0, 5).join(', ')}`, '49%')]),
  row([pic('streak', `${real ? '' : 'Sample data. '}${data.total} contributions, current streak ${cur.length} days, longest ${best.length} days`, '100%')]),
  row([pic('achievements', `Achievements: ${(cfg.achievements ?? []).join('; ')}`, '100%')]),
  row([pic('projects', 'Projects', '100%')]),
  row(projects.slice(0, 2)), row(projects.slice(2)),
  row(LINKS.map(([k, l]) => a(k === 'email' ? `mailto:${cfg.links.email}` : cfg.links[k], pic(`link-${k}`, l, '23%')))),
  row([pic('footer', 'git push origin main: Everything up-to-date', '100%')]),
].join('\n\n') + '\n');
console.log(`Rendered ${real ? 'with GitHub data' : 'with sample data'}${photo ? '' : ' (no photo: placeholder avatar)'}.`);
