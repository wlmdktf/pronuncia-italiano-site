// Leggiamo: 阅读短文 (单元类型 lettura)。短文和练习在同一页: 短文没有读音, 孩子自己读; 练习区 (问题 / 图卡 / 判断句) 点了才读。
// 每篇一个练习: abbina 按人物归类 (含干扰物) / scegli 选人选图 / vero 句子对不对。答错只抖一下, 可一直再试。
import * as A from './audio.js';
import * as P from './progress.js';
import { h, slug, pickN, pictureFor, topbar, celebrate, curriculum, navigate } from './views.js';

const upper = (text) => text.replaceAll('*', '').toUpperCase();
const storyKey = (unit, story) => `${unit.id}:${story.id}`;
const unitOf = (unitId) => curriculum().units.find(u => u.id === unitId);

// 判断句跟正文某句一字不差时用正文那句的音频 ID (与 scripts/generate_audio.py 同一规则)
export function statementAudio(story, n) {
  const plain = (s) => s.it.replaceAll('*', '');
  const same = story.sentences.findIndex(s => plain(s) === plain(story.exercise.statements[n]));
  return same >= 0 ? `read-${story.id}-${same + 1}` : `read-${story.id}-v${n + 1}`;
}

// "Il lupo *ama* la palla." → 全大写, 星号里的动词上色
function sentenceText(marked) {
  const out = h('span', { class: 'r-text' });
  marked.split('*').forEach((part, i) => {
    if (part) out.append(i % 2 ? h('b', { class: 'verb' }, part.toUpperCase()) : part.toUpperCase());
  });
  return out;
}

function letterChips(letters) {
  return h('div', { class: 'r-letters' }, ...letters.map(l => h('span', {}, l)));
}

function renderScene(scene) {
  const box = h('div', { class: `r-scene bg-${scene.bg}` });
  for (const it of scene.items) {
    const pic = pictureFor(it, 'r-prop' + (it.round ? ' round' : ''));
    const wrap = h('div', { class: 'r-item' + (it.flip ? ' flip' : '') }, pic);
    wrap.style.cssText = `left:${it.x}%;bottom:${it.y}%;width:${it.w}%`;
    box.append(wrap);
  }
  return box;
}

async function playLine(row, id) {
  document.querySelectorAll('.r-line.playing').forEach(el => el.classList.remove('playing'));
  row.classList.add('playing');
  const mine = row.playMark = {};
  await A.play(id);
  if (row.playMark === mine) row.classList.remove('playing');
}

// 练习里的判断句: 带读音 (正常 / 慢速)
function sentenceLine(marked, id) {
  const row = h('div', { class: 'r-line' });
  row.append(
    h('button', { class: 'r-say', onclick: () => playLine(row, id) }, sentenceText(marked)),
    h('button', { class: 'r-btn', 'aria-label': 'Ascolta', onclick: () => playLine(row, id) }, '🔊'),
    h('button', { class: 'r-btn slow', 'aria-label': 'Ascolta piano', onclick: () => playLine(row, id + '-slow') }, '🐢'));
  return row;
}

const storyLines = (story) => h('div', { class: 'r-lines' },
  ...story.sentences.map(s => h('p', { class: 'r-read' }, sentenceText(s.it))));

// ---------- 篇目 ----------
export function renderLettura(unitId) {
  const u = unitOf(unitId);
  const grid = h('div', { class: 'unit-grid r-menu' });
  u.stories.forEach((story, idx) => grid.append(h('button', {
    class: 'unit-card r-card', onclick: () => { A.sfx('tap'); navigate({ screen: 'storia', unitId, idx }); }
  },
    letterChips(story.letters),
    renderScene(story.scene),
    h('div', { class: 'name' }, upper(story.title.it)),
    h('div', { class: 'done' }, P.isDone(storyKey(u, story)) ? '⭐' : ''))));
  app().replaceChildren(topbar(u.title, { screen: 'home' }), grid);
}
const app = () => document.getElementById('app');

// ---------- 短文 + 练习 (同一页) ----------
export function renderStoria(unitId, idx) {
  const u = unitOf(unitId);
  const story = u.stories[idx];
  const ex = story.exercise;
  const stage = h('div', { class: `r-ex r-${ex.type}` });
  const ctx = {
    story, stage,
    alive: () => stage.isConnected,
    finish: () => { if (stage.isConnected) celebrate(storyKey(u, story), { screen: 'lettura', unitId }); },
    wrong: (el) => {
      A.sfx('no');
      el.classList.remove('no'); void el.offsetWidth; el.classList.add('no');
    },
  };
  app().replaceChildren(
    topbar(u.title, { screen: 'lettura', unitId }),
    h('div', { class: 'stage r-stage' },
      h('div', { class: 'r-page' },
        h('div', { class: 'r-head' },
          letterChips(story.letters),
          h('h1', { class: 'r-title' }, upper(story.title.it)),
          renderScene(story.scene)),
        storyLines(story),
        stage)));
  ({ abbina, scegli, vero })[ex.type](ex, ctx);
}

// 问题不自动播放, 免得打断孩子读短文; 点 🔊 才读
const prompt = (text, ids) => h('button', { class: 'chip big r-prompt', onclick: () => A.playSeq(ids, 300) }, '🔊 ', text);

function abbina(ex, ctx) {
  const ids = ['ui-lettura_abbina', `read-${ctx.story.id}-q1`];
  const total = ex.groups.reduce((n, g) => n + g.items.length, 0);
  let brush = null;
  let found = 0;
  const people = ex.groups.map((g, gi) => h('button', { class: `r-who g${gi}`, 'aria-pressed': 'false', onclick: () => {
    brush = gi;
    A.sfx('tap');
    people.forEach((b, n) => { b.classList.toggle('on', n === gi); b.setAttribute('aria-pressed', n === gi ? 'true' : 'false'); });
    grid.className = `r-grid paint${gi}`;
    A.play('word-' + slug(g.word));
  } }, pictureFor(g, 'pick-visual'), h('span', {}, g.word)));

  const cards = [...ex.groups.flatMap((g, gi) => g.items.map(w => ({ w, gi }))), ...ex.intrusi.map(w => ({ w, gi: -1 }))];
  const grid = h('div', { class: 'r-grid' }, ...pickN(cards, cards.length).map(({ w, gi }) => {
    const card = h('button', { class: 'pick-card' }, pictureFor(w, 'pick-visual'));
    card.addEventListener('click', async () => {
      if (card.classList.contains('ok')) return;
      if (brush === null) {   // 还没选人物: 不算错, 提示先选
        people.forEach(b => { b.classList.remove('hint'); void b.offsetWidth; b.classList.add('hint'); });
        A.play(ids[0]);
        return;
      }
      if (gi !== brush) return ctx.wrong(card);
      card.classList.add('ok', `g${gi}`);
      found++;
      const last = found === total;
      A.sfx('ok');
      await A.play('word-' + slug(w.word));
      if (last) ctx.finish();
    });
    return card;
  }));
  ctx.stage.append(prompt(upper(ex.q.it), ids), h('div', { class: 'r-people' }, ...people), grid);
}

function scegli(ex, ctx) {
  const body = h('div', { class: 'r-body' });
  const dots = h('div', { class: 'dots' }, ...ex.questions.map(() => h('i')));
  ctx.stage.append(dots, body);
  const ask = (n) => {
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i === n));
    const { q, correct, wrong } = ex.questions[n];
    const id = `read-${ctx.story.id}-q${n + 1}`;
    let done = false;
    const options = pickN([{ w: correct, ok: true }, ...wrong.map(w => ({ w, ok: false }))], 99);
    const grid = h('div', { class: `r-grid n${options.length}` }, ...options.map(({ w, ok }) => {
      const card = h('button', { class: 'pick-card' }, pictureFor(w, 'pick-visual'));
      card.addEventListener('click', async () => {
        if (done) return;
        if (!ok) return ctx.wrong(card);
        done = true;
        card.classList.add('ok', 'g0');
        A.sfx('ok');
        await A.play('word-' + slug(w.word));
        if (!ctx.alive()) return;
        if (n + 1 < ex.questions.length) ask(n + 1);
        else ctx.finish();
      });
      return card;
    }));
    body.replaceChildren(prompt(upper(q.it), [id]), grid);
    if (n > 0) A.play(id);   // 答对第一题后已经在答题, 下一题直接读出来
  };
  ask(0);
}

function vero(ex, ctx) {
  let solved = 0;
  const rows = ex.statements.map((s, n) => {
    const row = h('div', { class: 'r-claim' }, sentenceLine(s.it, statementAudio(ctx.story, n)));
    const answers = h('div', { class: 'r-answers' });
    for (const [label, value] of [['SÌ', true], ['NO', false]]) {
      const b = h('button', { class: 'r-answer' }, label);
      b.addEventListener('click', async () => {
        if (row.classList.contains('ok')) return;
        if (value !== s.ok) return ctx.wrong(b);
        row.classList.add('ok');
        b.classList.add('on');
        solved++;
        A.sfx('ok');
        if (solved === ex.statements.length) { await A.sleep(700); ctx.finish(); }
      });
      answers.append(b);
    }
    row.append(answers);
    return row;
  });
  const id = 'ui-lettura_vero';
  ctx.stage.append(prompt('È GIUSTA? SÌ O NO?', [id]), h('div', { class: 'r-claims' }, ...rows));
}
