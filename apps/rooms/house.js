const $ = id => document.getElementById(id);
const STEP = 10;              // percent of brightness for one click of the wheel
const WARMTH_STEPS = 10;      // clicks from a light's warmest white to its coolest
const HUE_STEP = 15;          // degrees of colour for one click: 24 clicks go once round
const RETRY_MS = 5000;        // how often to try again while the house cannot be reached
const SEND_MS = 200;          // a turn of the wheel is sent when the wheel has rested this long, so a spin is one command
const PENDING_MS = 3000;      // after a command is sent, a row shows what was asked this long, or until the house agrees
const REST_MS = 120000;       // back in front after this long away: start again on the House page
const TICK_MS = 8;            // vibration for a step of the wheel
const TAP_MS = 15;            // for a press: once for on, twice for off
const BUMP_MS = 40;           // the firmer one: the end of a range, or a list going round
const LIGHTS = '+lights';     // the sections of the House page, as ids among the areas: no Home Assistant area id has a "+"
const SCENES = '+scenes';
const DEVICES = '+devices';
// what a press on a light's tile does. 'toggle': turns it on or off, and while it is on its value ("60%") is a
// stop of its own that opens its settings. 'open': opens its settings with the outline on Power, and the value is only a word.
let LIGHT_PRESS = 'toggle';

/** The word for a hue in degrees. The bands are as people name colours, so they are not equal: yellow is narrow, green is wide. */
const hueWord = h => ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink'][[15, 45, 75, 165, 200, 260, 290, 345].findIndex(end => h < end)] ?? 'red';
const UI_ICONS = 'https://appassets.androidplatform.net/assets/ui/icons/';
/** An icon's address for --px. The page's own are made absolute, because a relative url() in --px is read from ui.css. */
const icon = name => `url("${name.startsWith('lightbulb') ? new URL(`icons/${name}.svg`, document.baseURI) : UI_ICONS + name + '.svg'}")`;
const COLOUR_MODES = ['hs', 'rgb', 'xy', 'rgbw', 'rgbww'];                              // Home Assistant's colour modes that take a hue
const WARM = [255, 147, 41], COOL = [201, 226, 255];                                    // the warmest and coolest white, drawn on the warmth scale

// ── the house as Home Assistant reported it, and what this page asked of it since
let latest = null, problem = '', noArea = 0, areas = [], reported = {};
const pending = {};           // entity id -> { want: { state, brightness, kelvin, hue }, until }: shown over the report until it agrees
const noAnswer = new Set();   // entity ids whose last command was refused or not carried out: their row says "no answer"
const doneUntil = {};         // scene id -> when its row stops saying "done"
const hueAsked = {};          // the hue last asked of each light: a lamp reports a nearby one, and the next step goes on from what was asked
let checkResult = '';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
/** brightness in percent; a light that is on with no brightness (on/off only) counts as 100 */
const percent = e => e.state !== 'on' ? 0 : e.brightness == null ? 100 : Math.max(1, Math.round(e.brightness / 2.55));
/** "Living room Lamp" under the Living room heading is just "Lamp". All lights has no room. */
const short = (name, area) => area && name.toLowerCase().startsWith(area.toLowerCase() + ' ') ? name.slice(area.length + 1) : name;
/** can this light change that: 'bright', 'warmth' or 'colour'? */
const can = (e, what) => what === 'bright' ? !!e.dims : what === 'warmth' ? (e.modes || []).includes('color_temp')
  : (e.modes || []).some(m => COLOUR_MODES.includes(m));
const onWord = x => x.state === 'unavailable' ? 'unavailable' : x.state === 'on' ? 'on' : 'off';
/** the real lights or switches behind a row: All lights stands for several */
const targets = x => x.lights || [x];

/** An entity as this page shows it: what was asked, over what the house last reported. */
function shown(e) {
  return { ...e, ...pending[e.id]?.want, kind: e.id.split('.')[0] };
}

/** "All lights" drawn as one light: on when any is, with the brightness of those that are on */
function together(lights, what = 'bright') {
  const on = lights.filter(e => e.state === 'on');
  const lead = on.find(e => can(e, what)) || on[0] || lights[0];
  return { id: 'all', kind: 'light', lights, name: 'All lights',
    state: on.length ? 'on' : lights.every(e => e.state === 'unavailable') ? 'unavailable' : 'off',
    dims: lights.some(e => e.dims), modes: [...new Set(lights.flatMap(e => e.modes || []))],
    brightness: on.length ? on.reduce((sum, e) => sum + (e.brightness ?? 255), 0) / on.length : null,
    kelvin: lead.kelvin, min_kelvin: lead.min_kelvin, max_kelvin: lead.max_kelvin, hue: lead.hue,
    part: on.length && on.length < lights.length ? `${on.length} of ${lights.length}` : '' };
}

const room = id => areas.find(a => a.id === id);
const SECTION_KIND = { [LIGHTS]: 'light', [SCENES]: 'scene', [DEVICES]: 'switch' };       // a section takes the colour and icon of this kind
/** A section's rows, as shown: All lights when there are two or more lights, then each light and switch (or scene), in room order. */
function things(a, what) {
  if (!a) return [];
  const es = a.entities.map(shown).filter(e => KINDS[e.kind]);
  const lights = es.filter(e => e.kind === 'light');
  return [...(lights.length > 1 ? [together(lights, what)] : []), ...es];
}
const thing = (roomId, id) => things(room(roomId), path[3]).find(x => x.id === id);
const onCount = a => a.entities.map(shown).filter(e => e.state === 'on').length;

// ── kinds of device, and the types of setting they are made of. A kind says what its row says, what a
// press does, and which settings it has. A setting is 'onoff', 'amount' (stops at two ends) or 'round'.
// Later kinds (fans, blinds...) are added here.
const POWER = { key: 'power', name: 'Power', type: 'onoff', says: onWord };
const SETTINGS = {
  bright: { key: 'bright', name: 'Brightness', type: 'amount', step: stepBrightness,
    says: x => x.state === 'on' ? percent(x) + '%' : onWord(x),
    steps: 100 / STEP, colour: () => null,           // a level, not a scale of colours
    index: x => Math.round(percent(x) / STEP) - 1,
    end: x => percent(x) === 0 ? -1 : percent(x) === 100 ? 1 : 0 },
  warmth: { key: 'warmth', name: 'Warmth', type: 'amount', step: stepWarmth,
    says: x => x.state !== 'on' ? onWord(x) : x.kelvin ? x.kelvin + 'K' : 'not in use',
    steps: WARMTH_STEPS + 1, colour: i => `rgb(${WARM.map((w, c) => Math.round(w + (COOL[c] - w) * i / WARMTH_STEPS))})`,
    index: x => x.state === 'on' && x.kelvin ? Math.round(clamp((x.kelvin - lo(x)) / (hi(x) - lo(x)), 0, 1) * WARMTH_STEPS) : -1,
    end: x => !x.kelvin ? 0 : x.kelvin <= lo(x) ? -1 : x.kelvin >= hi(x) ? 1 : 0 },
  // a light showing a white reports a hue too, so only one with no warmth is showing a colour
  colour: { key: 'colour', name: 'Colour', type: 'round', step: stepColour,
    says: x => x.state !== 'on' ? onWord(x) : x.kelvin == null && x.hue != null ? hueWord(x.hue) : 'not in use',
    steps: 360 / HUE_STEP, colour: i => `hsl(${i * HUE_STEP} 100% 50%)`,
    index: x => x.state === 'on' && x.kelvin == null && x.hue != null ? Math.round(x.hue / HUE_STEP) % (360 / HUE_STEP) : -1,
    end: () => 0 },
};
// icon: [off, on]; colour: the k- class of its rows
const KINDS = {
  light: { icon: ['lightbulb', 'lightbulb-solid'], colour: 'light', says: x => x.state !== 'on' ? onWord(x) : x.part || (x.dims ? percent(x) + '%' : 'on'), press: toggle,
    settings: x => ['bright', 'warmth', 'colour'].filter(w => can(x, w)).map(w => SETTINGS[w]) },
  switch: { icon: ['bolt', 'bolt'], colour: 'device', says: onWord, press: toggle, settings: () => [] },
  scene: { icon: ['sparkle', 'sparkle'], colour: 'scene', says: x => x.state === 'unavailable' ? 'unavailable' : justRan(x) ? 'done' : '', press: runScene, settings: () => [] },
};
const lo = x => x.min_kelvin || 2000, hi = x => x.max_kelvin || 6500;

// ── what one step of the wheel asks for. Pure, so the check below can test them.
const nextBrightness = (p, dir) => clamp(Math.round(p / STEP) * STEP + dir * STEP, 0, 100);
// up is cooler: the number of kelvin goes up
const nextKelvin = (k, low, high, dir) => Math.round(clamp((k || (low + high) / 2) + dir * (high - low) / WARMTH_STEPS, low, high));
function nextHue(now, last, dir) {
  const near = last != null && Math.abs((now - last + 540) % 360 - 180) < 20;      // still the colour this page set
  return (((near ? last : Math.round(now / HUE_STEP) * HUE_STEP) + dir * HUE_STEP) % 360 + 360) % 360;
}

/** The lights a setting changes: those that can, and of those only the ones that are on, if any are. */
function turning(x, what) {
  const es = targets(x).filter(e => e.state !== 'unavailable' && can(e, what));
  return es.some(e => e.state === 'on') ? es.filter(e => e.state === 'on') : es;
}
// Each step returns false when nothing changed: at the end of the range, or nothing to change.
// Brightness stepped down to 0 turns the light off.
function stepBrightness(x, dir) {
  const es = turning(x, 'bright'), ref = es[0];
  if (!ref) return false;
  const p = nextBrightness(percent(ref), dir);
  if (p === percent(ref)) return false;
  es.forEach(e => want(e, { state: p ? 'on' : 'off', brightness: p * 2.55 }));
  later(es, p ? 'turn_on' : 'turn_off', () => ({ brightness_pct: p }));
  return true;
}
function stepWarmth(x, dir) {
  const es = turning(x, 'warmth'), ref = es[0];
  if (!ref) return false;
  const k = nextKelvin(ref.kelvin, lo(ref), hi(ref), dir);
  if (k === ref.kelvin) return false;
  const kOf = e => clamp(k, lo(e), hi(e));           // each light within its own range of whites
  es.forEach(e => want(e, { state: 'on', kelvin: kOf(e) }));
  later(es, 'turn_on', e => ({ color_temp_kelvin: kOf(e) }));
  return true;
}
function stepColour(x, dir) {
  const es = turning(x, 'colour'), ref = es[0];
  if (!ref) return false;
  const h = nextHue(ref.hue ?? 0, hueAsked[ref.id], dir);
  es.forEach(e => { want(e, { state: 'on', hue: h, kelvin: null }); hueAsked[e.id] = h; });
  later(es, 'turn_on', () => ({ hs_color: [h, 100] }));
  return true;
}

/** A press on a light or switch: on, or off if any is on ("All lights": off if any is on). */
function toggle(x) {
  const es = targets(x).filter(e => e.state !== 'unavailable');
  if (!es.length) return r1.vibrate(BUMP_MS);
  const to = es.some(e => e.state === 'on') ? 'off' : 'on';
  const changing = es.filter(e => e.state !== to);
  changing.forEach(e => want(e, { state: to }));
  r1.vibrate(TAP_MS);
  if (to === 'off') setTimeout(() => r1.vibrate(TAP_MS), 120);
  send(changing, 'turn_' + to);
  paint();
}

/** A press on a scene: runs it, and its row says "done" for PENDING_MS. A scene has no state to wait for. */
function runScene(x) {
  if (x.state === 'unavailable') return r1.vibrate(BUMP_MS);
  r1.vibrate(TAP_MS);
  noAnswer.delete(x.id);
  doneUntil[x.id] = Date.now() + PENDING_MS;
  setTimeout(paint, PENDING_MS + 50);
  send([x], 'turn_on');
  paint();
}
const justRan = x => doneUntil[x.id] > Date.now();

// ── asked values: a row shows what was asked at once, until the house reports it or PENDING_MS pass
function want(e, fields) {
  pending[e.id] = { want: { ...pending[e.id]?.want, ...fields }, until: Date.now() + SEND_MS + PENDING_MS };
  noAnswer.delete(e.id);
  setTimeout(() => { settle(e.id); paint(); }, SEND_MS + PENDING_MS + 50);
}
/** Does the reported entity e agree with what was asked? Only the values that were asked are compared. */
function matches(asked, e) {
  if (asked.state !== e.state) return false;
  if (asked.state !== 'on') return true;
  return (asked.brightness == null || Math.abs(percent(e) - Math.round(asked.brightness / 2.55)) <= 5)
    && (asked.kelvin == null || (e.kelvin != null && Math.abs(e.kelvin - asked.kelvin) <= 150))
    && (asked.hue == null || (e.hue != null && Math.abs((e.hue - asked.hue + 540) % 360 - 180) <= 20));
}
/** Drops what was asked of id once the house agrees, or once time is up; then "no answer" if it is still not on or off as asked. */
function settle(id) {
  const p = pending[id], e = reported[id];
  if (!p) return;
  if (e && matches(p.want, e)) delete pending[id];
  else if (Date.now() >= p.until) { if (!e || e.state !== p.want.state) noAnswer.add(id); delete pending[id]; }
}
let sendTimer = 0;
function later(es, action, dataFor) { clearTimeout(sendTimer); sendTimer = setTimeout(() => send(es, action, dataFor), SEND_MS); }
/** One command for each light or switch; dataFor gives a light its own values (its own range of whites). */
async function send(es, action, dataFor = () => ({})) {
  const answers = await Promise.all(es.map(e => r1.haSet(e.id, action, dataFor(e))));
  answers.forEach((r, i) => {
    if (!r.error) return;
    noAnswer.add(es[i].id); delete pending[es[i].id]; delete doneUntil[es[i].id];
    console.log('rooms: ' + r.error);
  });
  if (answers.some(r => r.error)) paint();
}
const failed = x => targets(x).some(e => noAnswer.has(e.id));

// the house: now, and again after every change
r1.on('ha-areas', r => { latest = r; apply(); });
function apply() {
  const r = latest;
  problem = r.error || '';
  // after an error the last rooms stay, under the note, so the rows are still there when the house answers again
  if (!r.error) {
    noArea = r.noArea || 0;
    areas = JSON.parse(JSON.stringify(r.areas || []));    // a copy: the same answer goes to every page of the deck
    for (const a of areas) {                              // lights combined into a light group show as the group only
      const combined = new Set(a.entities.flatMap(e => e.members || []));
      a.entities = a.entities.filter(e => !combined.has(e.id));
    }
    // the House page by kind: every room's lights and plain switches, each with its room's name; every scene; and
    // the devices' own switches (a satellite's "Timer ringing"). A section with nothing in it is left out.
    areas = [
      { id: LIGHTS, name: 'Lights', entities: areas.flatMap(a => a.entities.filter(e => !e.of_device).map(e => ({ ...e, room: a.name }))) },
      { id: SCENES, name: 'Scenes', entities: r.scenes || [] },
      { id: DEVICES, name: 'Devices', entities: areas.flatMap(a => a.entities.filter(e => e.of_device)) },
    ].filter(a => a.entities.length);
    reported = Object.fromEntries(areas.flatMap(a => a.entities).map(e => [e.id, e]));
    Object.keys(pending).forEach(settle);
    // a room, light or setting that has gone: up to the level that is still there
    if (path[1] && !room(path[1])) path = ['house'];
    else if (path[2] && !thingNow()) path.length = 2;
    else if (path[3] && !KINDS[thingNow().kind].settings(thingNow()).some(s => s.key === path[3])) path.length = 3;
  }
  draw();
}

// ── where you are. path: ['house'], then a room's id, then a row's id (an entity, or 'all'), then a setting's key.
let path = ['house'], sel = 0, builtKey = '';
const selOf = {};             // the outlined stop of each level, kept while you are below it: path joined -> index
let stops = [];               // the open level's wheel stops, in order: { el, run }
let rows = [];                // the open level's painters: each fills in its row's parts
const here = () => path.join('/');
const thingNow = () => thing(path[1], path[2]);

function levelName(i) {
  if (i === 0) return 'House';
  if (i === 1) return room(path[1])?.name || '';
  if (i === 2) { const x = thingNow(); return x ? short(x.name, x.room) : ''; }
  return SETTINGS[path[3]].name;
}
/** What the open level's rows are made of. When it changes the rows are built again; otherwise they are only painted.
 * Never what is on: a report must not rebuild the rows, or the outline could land on another tile. */
function levelKey() {
  const x = thingNow();
  if (path.length === 1) return here() + ' ' + areas.map(a => a.id);
  if (path.length === 2) return here() + ' ' + things(room(path[1])).map(x => x.id + x.room + KINDS[x.kind].settings(x).length);
  if (path.length === 3) return here() + ' ' + KINDS[x.kind].settings(x).map(s => s.key);
  return here();
}

/** Opens the level of id; at, when given, is the stop to outline there. */
function openLevel(id, at) { selOf[here()] = sel; path.push(id); if (at != null) selOf[here()] = at; build(); r1.vibrate(TAP_MS); }
function up() { selOf[here()] = sel; path.pop(); build(); r1.vibrate(10); }
function jump(level) { selOf[here()] = sel; path.length = level + 1; build(); r1.vibrate(10); }
/** The House page, with the outline on stop at: Lights, Scenes, then Devices. */
function house(at) { path = ['house']; selOf.house = at; build(); }

function moveTo(i) {
  stops[sel]?.el.classList.remove('sel', 'pressed');
  sel = i;
  stops[sel]?.el.classList.add('sel');
  stops[sel]?.el.scrollIntoView({ block: 'nearest' });
}

/** Makes el a stop of the wheel. active() says whether the wheel stops on it now; only a light's value is ever not. */
function stop(el, run, active = () => true) {
  const i = stops.push({ el, run, active }) - 1;
  // blur: in the desktop browser a focused button would take the space bar too. A tap on a value that is not
  // a stop is a tap on its tile, the stop before it
  el.onclick = e => { e.stopPropagation(); el.closest('button').blur(); const at = active() ? i : i - 1; moveTo(at); stops[at].run(); };
}
/** A tile: one stop of the wheel, with the kind's colour and icon. A tap on it is a press on it. go: it opens something, so it ends in ›. */
function part(cls, run, { go = false, px = false } = {}) {
  const b = document.createElement('button');
  b.className = 'part ' + cls;
  b.innerHTML = (px ? '<i class="px" aria-hidden="true"></i>' : '') + '<span class="name"><span class="label"></span><small></small></span>'
    + '<span class="says"><span class="word"></span><span class="err" role="status"></span></span>' + (go ? '<span class="go" aria-hidden="true">›</span>' : '');
  stop(b, run);
  return b;
}
/** The next stop that is active now, going dir (1 or -1) from i, or -1 when there is none. */
function nextStop(i, dir) {
  for (i += dir; i >= 0 && i < stops.length; i += dir) if (stops[i].active()) return i;
  return -1;
}
/**
 * A row for a light, switch or scene: a press on its tile does what its kind says. A light's tile also holds
 * its value, which under 'toggle' is a stop while the light is on and opens its settings with the outline on
 * Brightness. The value is there from the start, so the row never changes its parts. now() gives it as shown now.
 */
function thingRow(x, now, nameOf) {
  const kind = KINDS[x.kind], light = x.kind === 'light', opens = light && LIGHT_PRESS === 'open';
  const main = part('main k-' + kind.colour, () => opens ? openLevel(x.id, 0) : kind.press(now()), { go: opens, px: true });
  let val = null;
  const valActive = () => { const y = now(); return LIGHT_PRESS === 'toggle' && y.state === 'on' && kind.settings(y).length > 0; };
  if (light) {
    val = Object.assign(document.createElement('span'), { className: 'val' });
    main.querySelector('.says').before(val);
    stop(val, () => openLevel(x.id, 1), valActive);
  }
  addRow([main], () => {
    const x = now(), name = nameOf(x);
    fill(main, name, light ? '' : kind.says(x), { on: x.state === 'on', away: x.state === 'unavailable', live: justRan(x), err: failed(x),
      px: kind.icon[x.state === 'on' ? 1 : 0] });
    if (x.kind !== 'scene') main.setAttribute('aria-pressed', x.state === 'on');
    if (val) {
      val.textContent = kind.says(x);
      val.classList.toggle('idle', !valActive());
      val.setAttribute('aria-label', name + ' settings');
    }
  });
}
function addRow(parts, paint) {
  const row = document.createElement('div');
  row.className = 'row';
  row.append(...parts);
  // painted before it is on the page, so a new level shows at once instead of fading in its colours
  paint();
  $('list').append(row);
  rows.push(paint);
}
/** Fills in a tile: on fills it (for on/off things only), away dashes it, live shows the word in white. small: a line under the name; px: its icon. */
function fill(b, name, word, { on = false, away = false, live = false, err = false, small = '', px = '' } = {}) {
  b.querySelector('.label').textContent = name;
  b.querySelector('small').textContent = small;
  b.querySelector('.word').textContent = word;
  b.querySelector('.err').textContent = err ? 'no answer' : '';
  if (px) b.querySelector('.px')?.style.setProperty('--px', icon(px));
  b.classList.toggle('on', on);
  b.classList.toggle('away', away);
  b.classList.toggle('live', live);
}

/** Builds the open level's rows and breadcrumbs from scratch. Only on a change of level, or of what the level is made of. */
function build() {
  stops = []; rows = [];
  $('list').textContent = '';
  const a = room(path[1]), x0 = thingNow();
  document.body.className = 'k-' + (path.length === 1 ? 'house' : x0 ? KINDS[x0.kind].colour : KINDS[SECTION_KIND[a.id]].colour);
  $('list').classList.toggle('house', path.length === 1);
  $('titlebar').classList.toggle('back', path.length > 1);
  if (path.length === 1) {
    areas.forEach(a => {
      const kind = KINDS[SECTION_KIND[a.id]];
      const b = part('main big k-' + kind.colour, () => openLevel(a.id), { go: true, px: true });
      // a scene is never on: the Scenes tile says how many there are
      addRow([b], () => {
        const r = room(a.id), n = onCount(r);
        fill(b, r.name, '', { on: n > 0, small: a.id === SCENES ? String(r.entities.length) : n ? n + ' on' : 'off', px: kind.icon[n > 0 ? 1 : 0] });
      });
    });
  }
  else if (path.length === 2) {
    // a room's name above its rows, when more than one room has rows
    const xs = things(a), heads = new Set(xs.map(x => x.room).filter(Boolean)).size > 1;
    xs.forEach((x, i) => {
      if (heads && x.room && x.room !== xs[i - 1]?.room) $('list').append(Object.assign(document.createElement('div'), { className: 'head', textContent: x.room }));
      thingRow(x, () => thing(a.id, x.id), x => short(x.name, x.room));
    });
  }
  else if (path.length === 3) {
    const kind = KINDS[x0.kind];
    [POWER, ...kind.settings(x0)].forEach(s => {
      const onoff = s.type === 'onoff';
      const b = part('main k-' + kind.colour, () => onoff ? kind.press(thingNow()) : openLevel(s.key), { go: !onoff });
      addRow([b], () => {
        const x = thingNow();
        fill(b, s.name, s.says(x), { on: onoff && x.state === 'on', away: x.state === 'unavailable', live: !onoff, err: failed(x) });
        if (onoff) b.setAttribute('aria-pressed', x.state === 'on');
      });
    });
  } else {
    const s = SETTINGS[path[3]];
    $('steps').textContent = '';
    for (let i = 0; i < s.steps; i++) {
      const seg = document.createElement('i');
      seg.className = 'seg';
      if (s.colour(i)) { seg.style.background = s.colour(i); seg.style.borderColor = s.colour(i); }
      $('steps').append(seg);
    }
    $('value').setAttribute('aria-label', s.name);
    $('value').setAttribute('aria-valuemax', s.steps - 1);
  }
  buildCrumbs();
  builtKey = levelKey();
  sel = clamp(selOf[here()] ?? 0, 0, Math.max(0, stops.length - 1));
  paint();
  moveTo(sel);
}

/**
 * The breadcrumbs for the level names above this one: as many as fit (fits(labels) says whether they
 * do), the earliest folded into one '…' that jumps to the last level it hides. The last name always stays.
 */
function collapse(names, fits) {
  for (let cut = 0; ; cut++) {
    const shownCrumbs = [...(cut ? [{ label: '…', level: cut - 1 }] : []), ...names.slice(cut).map((label, i) => ({ label, level: cut + i }))];
    if (cut >= names.length - 1 || fits(shownCrumbs.map(c => c.label))) return shownCrumbs;
  }
}
function buildCrumbs() {
  const box = $('crumbs');
  const put = crumbs => {
    box.textContent = '';
    crumbs.forEach((c, i) => {
      if (i) box.append(Object.assign(document.createElement('span'), { className: 'sep', textContent: '›', ariaHidden: 'true' }));
      const b = Object.assign(document.createElement('button'), { className: 'crumb', textContent: c.label });
      b.onclick = () => jump(c.level);
      box.append(b);
    });
  };
  const names = path.slice(0, -1).map((_, i) => levelName(i));
  put(collapse(names, labels => { put(labels.map(label => ({ label }))); return box.scrollWidth <= box.clientWidth; }));
  box.lastChild?.classList.add('last');      // a name too long even alone ends in an ellipsis
}

function noteText() {
  if (checkResult) return checkResult;
  if (!latest) return 'Looking for the house';
  if (problem) return problem;
  if (!areas.length) return 'Nothing to show yet. In Home Assistant, add the label expose-to-r1 to a room, and to the lights and switches in it. A scene needs only its own label.'
    + (noArea ? ` ${noArea} labelled ${noArea > 1 ? 'things are' : 'thing is'} in a room without the label.` : '');
  return '';
}

/** Builds the level again if what it is made of changed; otherwise updates the rows in place. */
function draw() { if (levelKey() !== builtKey) build(); else paint(); }

/** Updates the text and classes of the open level's nodes. Creates no nodes. */
function paint() {
  const note = noteText(), open = path.length === 4;
  $('note').textContent = note;
  $('list').hidden = !!note || open;
  $('open').hidden = !!note || !open;
  $('title').textContent = levelName(path.length - 1);
  const a = room(path[1]);
  // how many are on, in the title bar of the House page and of a section; nothing when none is
  const onNow = path.length === 1 ? areas.reduce((n, a) => n + onCount(a), 0) : path.length === 2 ? onCount(a) : 0;
  $('count').textContent = !note && onNow ? onNow + ' on' : '';
  rows.forEach(p => p());
  if (open && !note) paintOpen();
  // a value that stopped being a stop (its light went off) hands the outline to its tile, the stop before it
  if (stops[sel] && !stops[sel].active()) moveTo(sel - 1);
}
function paintOpen() {
  const s = SETTINGS[path[3]], x = thingNow(), word = s.says(x), at = s.index(x), level = !s.colour(0);
  const end = s.type === 'amount' && x.state !== 'unavailable' ? s.end(x) : 0;
  $('value').textContent = word;
  $('value').classList.toggle('long', word.length > 8);
  $('value').setAttribute('aria-valuenow', Math.max(0, at));
  $('value').setAttribute('aria-valuetext', word);
  $('openerr').textContent = failed(x) ? 'no answer' : '';
  [...$('steps').children].forEach((seg, i) => {
    seg.classList.toggle('lit', level && i <= at);
    seg.classList.toggle('at', !level && i === at);
  });
  $('minus').classList.toggle('end', end < 0);
  $('plus').classList.toggle('end', end > 0);
}

/** One step of the open setting: a tick, or a bump at an end. */
function stepOpen(dir) {
  r1.vibrate(SETTINGS[path[3]].step(thingNow(), dir) ? TICK_MS : BUMP_MS);
  paint();
}
$('minus').onclick = () => stepOpen(-1);
$('plus').onclick = () => stepOpen(1);
$('done').onclick = () => { $('done').blur(); up(); };
// a tap on the title bar, below the House page: up one level, as its box says
$('titlebar').onclick = () => { if (path.length > 1) up(); };

// ── the inputs. The wheel acts on what is outlined: it moves in a list, it changes an open setting.
// A press does what the outlined thing says.
r1.on('wheel', e => {
  const dir = e.dir === 'down' ? 1 : -1;
  if (noteText()) { if (path.length === 1) r1.deck(dir > 0 ? 'next' : 'prev'); return; }
  if (path.length === 4) return stepOpen(e.dir === 'up' ? 1 : -1);
  const to = nextStop(sel, dir);
  if (to >= 0) { moveTo(to); return r1.vibrate(TICK_MS); }
  // the House page is a page of the deck: past its ends the deck flips. Every list below it goes round.
  if (path.length === 1) return r1.deck(dir > 0 ? 'next' : 'prev');
  if (!stops.length) return;
  moveTo(nextStop(dir > 0 ? -1 : stops.length, dir));
  r1.vibrate(BUMP_MS);
});
const pressable = () => path.length === 4 ? $('done') : stops[sel]?.el;
const unpress = () => document.querySelectorAll('.pressed').forEach(el => el.classList.remove('pressed'));
// "down" and "up" show the press at once: "press" itself comes about 0.3 s after the button is let go
r1.on('button', e => {
  if (e.type === 'down') pressable()?.classList.add('pressed');
  else if (e.type === 'up') unpress();
  else if (e.type === 'press' && !noteText()) path.length === 4 ? up() : stops[sel]?.run();
});
// a double press or a swipe to the right: up one level. On the House page the deck shows the clock.
r1.on('back', e => {
  unpress();
  if (path.length > 1) { up(); if (e) e.handled = true; }
  else if (!r1.inDeck) r1.home();
});

/**
 * Runs the checks of the logic that can break quietly, and writes "checks pass" or the first failure on
 * the screen. Commands go to a recorder, so the check never reaches the house.
 */
function check() {
  const sent = [];
  r1.haSet = async (id, action, data) => { sent.push([id, action, data]); return { ok: true }; };
  r1.vibrate = r1.deck = () => {};
  const ok = (cond, what) => { if (!cond) throw new Error(what); };
  try {
    ok(matches({ state: 'on', brightness: 153 }, { state: 'on', brightness: 163 }), '64% agrees with 60%');
    ok(!matches({ state: 'on', brightness: 153 }, { state: 'on', brightness: 179 }), '70% does not agree with 60%');
    ok(!matches({ state: 'off' }, { state: 'on', brightness: 0 }), 'on does not agree with off');
    ok(matches({ state: 'on', hue: 5 }, { state: 'on', hue: 350 }), 'a hue agrees across 0 degrees');
    ok(!matches({ state: 'on', kelvin: 2700 }, { state: 'on', kelvin: 2900 }), '2900K does not agree with 2700K');

    const names = ['Rooms', 'Living room', 'Corner light'], labels = cs => cs.map(c => c.label).join(' › ');
    ok(labels(collapse(names, () => true)) === names.join(' › '), 'breadcrumbs that fit are all shown');
    const cut = collapse(names, l => l.join(' › ').length <= 20);
    ok(labels(cut) === '… › Corner light' && cut[0].level === 1, 'the earliest breadcrumbs fold into …');
    ok(collapse(names, () => false).length === 2, 'the last breadcrumb stays when none fit');

    ok(nextBrightness(100, 1) === 100 && nextBrightness(4, -1) === 0 && nextBrightness(63, 1) === 70, 'brightness steps and stops at its ends');
    ok(nextKelvin(6500, 2000, 6500, 1) === 6500 && nextKelvin(2000, 2000, 6500, -1) === 2000 && nextKelvin(2000, 2000, 6500, 1) === 2450, 'warmth steps and stops at its ends');
    ok(nextHue(350, null, 1) === 0 && nextHue(0, null, -1) === 345 && nextHue(33, 30, 1) === 45, 'colour goes round');
    ok(hueWord(60) === 'yellow' && hueWord(30) === 'orange' && hueWord(350) === 'red' && hueWord(240) === 'blue', 'a hue has the word people use for it');

    const house0 = () => ({ areas: [
      { id: 'den', name: 'Den', entities: [
        { id: 'light.a', name: 'Den lamp', state: 'off', dims: true, modes: ['brightness'] },
        { id: 'light.b', name: 'Shelf', state: 'on', brightness: 255, dims: true, modes: ['brightness'] },
        { id: 'switch.c', name: 'Fan', state: 'off' },
        { id: 'switch.e', name: 'Hub Timer ringing', state: 'off', of_device: true }] },
      { id: 'porch', name: 'Porch', entities: [{ id: 'light.p', name: 'Porch light', state: 'off', dims: true, modes: ['brightness'] }] }],
      scenes: [{ id: 'scene.d', name: 'Evening', state: 'unknown' }] });
    const wheel = dir => __r1emit('wheel', { dir }), buttons = () => [...$('list').querySelectorAll('button')];
    latest = house0(); apply();
    ok(areas.map(a => a.id).join() === [LIGHTS, SCENES, DEVICES].join() && stops.length === 3 && stops[0].el.textContent.includes('Lights'),
      'Lights is the first row of the House page');
    ok(stops[1].el.querySelector('small').textContent === '1', 'the Scenes row says how many scenes there are');
    ok(room(DEVICES).entities[0].id === 'switch.e' && !room(LIGHTS).entities.some(e => e.id === 'switch.e'),
      "a device's own switch is under Devices, the last row, and not in Lights");

    stops[0].run();                                   // Lights: All lights, Den: lamp, Shelf, Fan, Porch: light
    const heads = [...$('list').querySelectorAll('.head')];
    ok(heads.map(h => h.textContent).join() === 'Den,Porch' && !stops.some(s => s.el.classList.contains('head')), 'a room heading is not a stop');
    const tile = name => stops.findIndex(s => s.el.classList.contains('part') && s.el.querySelector('.label').textContent === name);
    const lamp = tile('lamp'), shelf = tile('Shelf'), porch = tile('light');
    ok(lamp > 0 && shelf > 0 && porch > 0, 'a light is named without its room');
    moveTo(lamp); wheel('down');
    ok(sel === shelf, "the wheel passes an off light's value");
    wheel('down');
    ok(sel === shelf + 1 && stops[sel].el.classList.contains('val'), "and stops on an on light's");
    stops[sel].run();
    ok(path.join('/') === 'house/+lights/light.b' && sel === 1 && !sent.length, 'a press on the value opens settings with the outline on Brightness, and sends nothing');
    stops[0].run(); up();                             // Power off, then back
    ok(sent.length === 1 && sent[0][0] === 'light.b' && sent[0][1] === 'turn_off' && sel === shelf, "back from settings after Power off, the outline is on that light's tile");

    const before = buttons();
    moveTo(porch);
    latest.areas[0].entities[0].state = 'on'; latest.areas[0].entities[0].brightness = 128; apply();
    ok(sel === porch && buttons().every((b, i) => b === before[i]), 'a report that turns on a light above the outline leaves the outline on the same tile');
    latest = house0(); apply();
    stops[lamp + 1].el.click();                       // the off lamp's value
    ok(sel === lamp && sent.length === 2 && sent[1][0] === 'light.a' && sent[1][1] === 'turn_on', 'a tap on a value that is not a stop presses its tile');
    apply();                                          // the house still reports it off
    ok(buttons().length === before.length && buttons().every((b, i) => b === before[i]), 'a press and a report change the rows in place');
    ok(stops[lamp].el.classList.contains('on') && stops[lamp + 1].el.textContent === '100%', 'the row shows what was asked');
    stops[lamp + 1].run(); stops[1].run();            // the lamp's value, then Brightness
    ok(path.join('/') === 'house/+lights/light.a/bright' && sent.length === 2, 'opening a setting sends nothing');

    house(1); stops[1].run();                         // Scenes
    const scenesBefore = buttons();
    stops[0].run();
    ok(sent.length === 3 && sent[2][0] === 'scene.d' && sent[2][1] === 'turn_on', 'a press inside Scenes runs the scene');
    latest.scenes[0].state = new Date().toISOString(); apply();     // the house reports when it ran
    ok(stops[0].el.textContent.includes('done') && !stops[0].el.hasAttribute('aria-pressed'), 'the scene says done');
    ok(buttons().every((b, i) => b === scenesBefore[i]), 'a scene and its report change the rows in place');

    latest = { areas: [], scenes: [], noArea: 2 }; apply();
    ok(path.join('/') === 'house' && noteText().startsWith('Nothing to show yet') && noteText().includes('2 labelled things'),
      'an empty house shows the hint');

    LIGHT_PRESS = 'open';
    latest = house0(); apply(); house(0); stops[0].run();
    const seen = new Set([sel]);
    for (let i = 0; i < stops.length; i++) { wheel('down'); seen.add(sel); }
    ok(seen.size === 5 && [...seen].every(i => stops[i].el.classList.contains('part')), "under 'open' the wheel stops once per light or switch");
    const n = sent.length;
    stops[tile('Shelf') + 1].el.click();              // a tap on the value is a press on the tile
    ok(path.join('/') === 'house/+lights/light.b' && sel === 0 && sent.length === n, "under 'open' a press opens settings with the outline on Power");
    checkResult = 'checks pass';
  } catch (err) {
    checkResult = 'check failed: ' + err.message;
  }
  LIGHT_PRESS = 'toggle';
  paint();
}

let front = !r1.inDeck, pausedAt = 0;     // in the home deck this page waits for 'resume'; opened by itself it starts at once
if (location.hash === '#check') check();
else {
  // in front: watch the house. Away (another page, or the screen off): stop, to save the battery.
  // Flipped to, or back after REST_MS: the House page, so a turn never changes a light on a screen nobody remembers opening.
  r1.on('resume', e => {
    front = true; unpress();
    const from = e?.from || 'back';
    if (from !== 'back' || Date.now() - pausedAt > REST_MS) house(from === 'next' ? Math.max(0, areas.length - 1) : 0);
    r1.haWatch();
  });
  // a hold shows Penguin Frog and pauses this page before any "up" arrives
  r1.on('pause', () => { front = false; pausedAt = Date.now(); unpress(); r1.haUnwatch(); });
  setInterval(() => { if (front && problem) r1.haWatch(); }, RETRY_MS);
  r1.deckPages(1, 0);
  build();
  if (front) r1.haWatch();
}
