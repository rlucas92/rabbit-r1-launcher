const $ = id => document.getElementById(id);
const STEP = 10;              // percent of brightness for one click of the wheel
const WARMTH_STEPS = 10;      // clicks from a light's warmest white to its coolest
const HUE_STEP = 15;          // degrees of colour for one click: 24 clicks go once round
const RETRY_MS = 5000;        // how often to try again while the house cannot be reached
const SEND_MS = 200;          // a turn of the wheel is sent when the wheel has rested this long, so a spin is one command
const PENDING_MS = 3000;      // after a command is sent, a row shows what was asked this long, or until the house agrees
const REST_MS = 120000;       // back in front after this long away: start again on the first level
const TICK_MS = 8;            // vibration for a step of the wheel
const TAP_MS = 15;            // for a press: once for on, twice for off
const BUMP_MS = 40;           // the firmer one: the end of a range, or a list going round
const LIGHTS = '+lights';     // the sections, as ids among the areas: no Home Assistant area id has a "+"
const DEVICES = '+devices';
const SHORTCUTS = '+shortcuts';
// which deck page this is: 'house' (Lights and Devices) or 'shortcuts'. Shortcuts loads this script from ../rooms/,
// and ?shortcuts opens it from the rooms folder alone. Only check() changes it
let ROOT = document.documentElement.dataset.root || (location.search === '?shortcuts' ? 'shortcuts' : 'house');

/** The word for a hue in degrees. The bands are as people name colours, so they are not equal: yellow is narrow, green is wide. */
const hueWord = h => ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink'][[15, 45, 75, 165, 200, 260, 290, 345].findIndex(end => h < end)] ?? 'red';
const UI_ICONS = 'https://appassets.androidplatform.net/assets/ui/icons/';
const HERE = document.currentScript.src;      // this script's address: the page's own icons are beside it, for Shortcuts too
/** An icon's address for --px. The page's own are made absolute, because a relative url() in --px is read from ui.css. */
const icon = name => `url("${name.startsWith('lightbulb') ? new URL(`icons/${name}.svg`, HERE) : UI_ICONS + name + '.svg'}")`;
const NO_ICON = 'linear-gradient(transparent, transparent)';                            // --px for an icon that has not come yet
const COLOUR_MODES = ['hs', 'rgb', 'xy', 'rgbw', 'rgbww'];                              // Home Assistant's colour modes that take a hue
const WARM = [255, 147, 41], COOL = [201, 226, 255];                                    // the warmest and coolest white, drawn on the warmth scale

// ── the house as Home Assistant reported it, and what this page asked of it since
let latest = null, problem = '', noArea = 0, areas = [], reported = {};
const pending = {};           // entity id -> { want: { state, brightness, kelvin, hue }, until }: shown over the report until it agrees
const noAnswer = new Set();   // entity ids whose last command was refused or not carried out: their row says "no answer"
const doneUntil = {};         // shortcut id -> when its row stops saying "done"
const hueAsked = {};          // the hue last asked of each light: a lamp reports a nearby one, and the next step goes on from what was asked
let checkResult = '';
// a new connection refuses commands until it has sent its first list: until then they are held here
let awaiting = false, held = [], heldTimer = 0;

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
const SECTION_KIND = { [LIGHTS]: 'light', [DEVICES]: 'switch', [SHORTCUTS]: 'scene' };    // a section takes the colour and icon of this kind
/** The section whose rows are open: one of House's, or Shortcuts' only one. */
const section = () => room(path[1] || SHORTCUTS);
/** A section's rows, as shown: All lights when there are two or more lights, then each light and switch (or shortcut), in room order. */
function things(a, what) {
  if (!a) return [];
  const es = a.entities.map(shown).filter(e => KINDS[e.kind]);
  const lights = es.filter(e => e.kind === 'light');
  return [...(lights.length > 1 ? [together(lights, what)] : []), ...es];
}
const thing = (roomId, id) => things(room(roomId), tab).find(x => x.id === id);
// a script is "on" while it runs: only lights and switches count
const onCount = a => a.entities.map(shown).filter(e => e.state === 'on' && !KINDS[e.kind]?.action).length;

// ── kinds of device, and the types of setting they are made of. A kind says what its row says, what a
// press does, and which settings it has. A setting is 'amount' (stops at two ends) or 'round'.
// Later kinds (fans, blinds...) are added here.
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
// What a script's row says while it runs, from the press, until the house reports it has ended. List a script here
// when it takes more than a few seconds. One that is not listed says "done" at the press, as a scene does, and
// "running" only if the house still reports it running after that.
const RUNNING = {
  'script.frame_next_picture': 'waking the frame',
  'script.frame_previous_picture': 'waking the frame',
  'script.frame_sync': 'syncing',
};
/** Is this a script that is running? Home Assistant reports a script "on" while it runs; a scene's and a button's state is a time. */
const running = x => !!KINDS[x.id.split('.')[0]]?.action && x.state === 'on';
/**
 * A shortcut: never on, says "done" after a press, which sends action. A script that is running says so instead.
 * "done" comes first, so a quick script never goes from "done" to "running" and back. head: its heading on Shortcuts.
 */
const shortcut = (px, action, head) => ({ icon: [px, px], colour: 'scene', action, head, press: run, settings: () => [],
  says: x => x.state === 'unavailable' ? 'unavailable' : justRan(x) ? 'done' : running(x) ? RUNNING[x.id] || 'running' : '' });
// icon: [off, on], used when Home Assistant has none set; colour: the k- class of its rows
const KINDS = {
  light: { icon: ['lightbulb', 'lightbulb-solid'], colour: 'light', says: x => x.state !== 'on' ? onWord(x) : x.part || (x.dims ? percent(x) + '%' : 'on'), press: toggle,
    settings: x => ['bright', 'warmth', 'colour'].filter(w => can(x, w)).map(w => SETTINGS[w]) },
  switch: { icon: ['bolt', 'bolt'], colour: 'device', says: onWord, press: toggle, settings: () => [] },
  scene: shortcut('sparkle', 'turn_on', 'Scenes'),
  script: shortcut('code', 'turn_on', 'Scripts'),
  button: shortcut('bolt', 'press', 'Buttons'),
  input_button: shortcut('bolt', 'press', 'Buttons'),
};
const HEADS = ['Scenes', 'Scripts', 'Buttons'];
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

/**
 * A press on a shortcut: runs or presses it, and its row says "done" for PENDING_MS. A scene or a button has no state
 * to wait for. A script listed in RUNNING is asked to be on, as a light is: its row says its text at once, and
 * "no answer" if the house does not report it running in time. A script that is running is not started again.
 */
function run(x) {
  if (x.state === 'unavailable' || running(x)) return r1.vibrate(BUMP_MS);
  r1.vibrate(TAP_MS);
  noAnswer.delete(x.id);
  if (RUNNING[x.id]) { delete doneUntil[x.id]; want(x, { state: 'on' }); }
  else doneFor(x.id);
  send([x], KINDS[x.kind].action);
  paint();
}
function doneFor(id) { doneUntil[id] = Date.now() + PENDING_MS; setTimeout(paint, PENDING_MS + 50); }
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
/**
 * One command for each light, switch or shortcut; dataFor gives a light its own values (its own range of whites).
 * Sent at once, unless the connection has not sent its first list yet: then it is held until that list comes.
 */
async function send(es, action, dataFor = () => ({})) {
  if (awaiting) {
    if (!held.length) heldTimer = setTimeout(expireHeld, PENDING_MS);
    held.push({ es, action, dataFor });
    return;
  }
  const answers = await Promise.all(es.map(e => r1.haSet(e.id, action, dataFor(e))));
  answers.forEach((r, i) => {
    if (!r.error) return;
    refused(es[i].id);
    console.log('rooms: ' + r.error);
  });
  if (answers.some(r => r.error)) paint();
}
function refused(id) { noAnswer.add(id); delete pending[id]; delete doneUntil[id]; }
/** Drops what was asked of shortcuts. A page that stops watching gets no reports, so settle() would say "no answer" for a script that is running. */
function forgetAsked() { Object.keys(pending).filter(id => KINDS[id.split('.')[0]]?.action).forEach(id => delete pending[id]); }
const failed = x => targets(x).some(e => noAnswer.has(e.id));
/** Asks the launcher to watch the house; what is sent before its first list is held. */
function watch() { awaiting = true; r1.haWatch(); }
/** The held commands, taken out of the queue. */
function takeHeld() { const h = held; held = []; clearTimeout(heldTimer); return h; }
/** No list came in time, or an error did: the held commands are not sent, and their rows say "no answer". */
function expireHeld() { takeHeld().forEach(c => c.es.forEach(e => refused(e.id))); paint(); }

// the house: now, and again after every change
r1.on('ha-areas', r => {
  latest = r; awaiting = false;
  if (r.error) expireHeld();
  // what was held goes out now, and its rows show what was asked for PENDING_MS from now
  const h = takeHeld();
  h.forEach(c => c.es.forEach(e => { if (pending[e.id]) want(e, {}); if (doneUntil[e.id]) doneFor(e.id); }));
  apply();
  h.forEach(c => {
    // a held press on a script that this list reports running is not sent: its row says it is running
    const busy = c.es.filter(e => reported[e.id] && running(reported[e.id]));
    busy.forEach(e => delete doneUntil[e.id]);
    if (!busy.length) send(c.es, c.action, c.dataFor);
  });
  if (h.length) paint();
});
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
    // House by kind: every room's lights and plain switches, each with its room's name, then the devices' own
    // switches (a satellite's "Timer ringing"). Shortcuts: one section, by kind, each kind under its heading.
    // A section with nothing in it is left out.
    const shortcuts = (r.shortcuts || []).map(e => ({ ...e, head: KINDS[e.id.split('.')[0]]?.head }))
      .sort((a, b) => HEADS.indexOf(a.head) - HEADS.indexOf(b.head) || a.name.localeCompare(b.name));
    areas = (ROOT === 'shortcuts' ? [{ id: SHORTCUTS, name: 'Shortcuts', entities: shortcuts }] : [
      { id: LIGHTS, name: 'Lights', entities: areas.flatMap(a => a.entities.filter(e => !e.of_device).map(e => ({ ...e, room: a.name }))) },
      { id: DEVICES, name: 'Devices', entities: areas.flatMap(a => a.entities.filter(e => e.of_device)) },
    ]).filter(a => a.entities.length);
    const was = reported;
    reported = Object.fromEntries(areas.flatMap(a => a.entities).map(e => [e.id, e]));
    // a script that is reported running, or that has just ended, has answered, however late: its "no answer" goes.
    // One that has ended says "done"
    for (const e of Object.values(reported)) {
      const ended = was[e.id] && running(was[e.id]) && !running(e);
      if (running(e) || ended) noAnswer.delete(e.id);
      if (ended) doneFor(e.id);
    }
    Object.keys(pending).forEach(settle);
    // a section or light that has gone, or a light left with nothing to set: up to the level that is still there.
    // A setting that has gone: the light's first
    const x = thingNow(), settings = x ? KINDS[x.kind].settings(x) : [];
    if (path[1] && !room(path[1])) path = [ROOT];
    else if (path[2] && !settings.length) path.length = 2;
    else if (path[2] && !settings.some(s => s.key === tab)) tab = settings[0].key;
  }
  draw();
}

// ── where you are. path: [ROOT], then a section's id, then a light's id (an entity, or 'all'): its page.
// Shortcuts has its rows on its first level, and nothing below it.
let path = [ROOT], sel = 0, builtKey = '', tab = 'bright';   // tab: the key of the setting a light's page shows
const selOf = {};             // the outlined stop of each level, kept while you are below it: path joined -> index
let stops = [];               // the open level's wheel stops, in order: { el, run }
let rows = [];                // the open level's painters: each fills in its row's parts
const here = () => path.join('/');
const thingNow = () => thing(path[1], path[2]);
const houseLevel = () => ROOT === 'house' && path.length === 1;     // House's tall tiles, one for each section

function levelName(i) {
  if (i === 0) return ROOT === 'shortcuts' ? 'Shortcuts' : 'House';
  if (i === 1) return room(path[1])?.name || '';
  const x = thingNow(); return x ? short(x.name, x.room) : '';
}
/** What the open level's rows are made of. When it changes the rows are built again; otherwise they are only painted.
 * Never what is on, nor the tab: a report must not rebuild the rows, or the outline could land on another tile. */
function levelKey() {
  const x = thingNow();
  if (houseLevel()) return here() + ' ' + areas.map(a => a.id);
  if (path.length < 3) return here() + ' ' + things(section()).map(x => x.id + x.room + KINDS[x.kind].settings(x).length);
  return here() + ' ' + KINDS[x.kind].settings(x).map(s => s.key);
}

function openLevel(id) { selOf[here()] = sel; path.push(id); build(); r1.vibrate(TAP_MS); }
function up() { selOf[here()] = sel; path.pop(); build(); r1.vibrate(10); }
function jump(level) { selOf[here()] = sel; path.length = level + 1; build(); r1.vibrate(10); }
/** The first level, with the outline on stop at (House: Lights, then Devices); past the last stop is the last. */
function house(at) { path = [ROOT]; selOf[ROOT] = at; build(); }

function moveTo(i) {
  stops[sel]?.el.classList.remove('sel', 'pressed');
  sel = i;
  stops[sel]?.el.classList.add('sel');
  stops[sel]?.el.scrollIntoView({ block: 'nearest' });
}

/** Makes el a stop of the wheel. */
function stop(el, run) {
  const i = stops.push({ el, run }) - 1;
  // blur: in the desktop browser a focused button would take the space bar too
  el.onclick = e => { e.stopPropagation(); el.blur(); moveTo(i); run(); };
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
/**
 * A row for a light, switch or shortcut: one tile, one stop. A light with something to set opens its page; anything
 * else does what its kind says at a press. now() gives it as shown now.
 */
function thingRow(x, now, nameOf) {
  const kind = KINDS[x.kind], opens = kind.settings(x).length > 0;
  const main = part('main k-' + kind.colour, () => {
    if (!opens) return kind.press(now());
    tab = kind.settings(now())[0].key;
    openLevel(x.id);
  }, { go: opens, px: true });
  addRow([main], () => {
    const x = now();
    fill(main, nameOf(x), kind.says(x), { on: !kind.action && x.state === 'on', away: x.state === 'unavailable', live: justRan(x) || running(x),
      doing: running(x) && !justRan(x), err: failed(x), px: entityIcon(x) });
    if (!opens && !kind.action) main.setAttribute('aria-pressed', x.state === 'on');
  });
}
function addRow(parts, paint, box = $('list')) {
  const row = document.createElement('div');
  row.className = 'row';
  row.append(...parts);
  // painted before it is on the page, so a new level shows at once instead of fading in its colours
  paint();
  box.append(row);
  rows.push(paint);
}
/**
 * Fills in a tile: on fills it (for on/off things only), away dashes it, live shows the word in white, doing lets the
 * word take two lines (a running script's text). small: a line under the name; px: its icon's address, or none yet.
 */
function fill(b, name, word, { on = false, away = false, live = false, doing = false, err = false, small = '', px = '' } = {}) {
  b.querySelector('.label').textContent = name;
  b.querySelector('small').textContent = small;
  b.querySelector('.word').textContent = word;
  b.querySelector('.err').textContent = err ? 'no answer' : '';
  b.querySelector('.px')?.style.setProperty('--px', px || NO_ICON);
  b.classList.toggle('on', on);
  b.classList.toggle('away', away);
  b.classList.toggle('live', live);
  b.classList.toggle('doing', doing);
}

// ── Home Assistant's icons (Material Design Icons), drawn as pixels: each cell of the 24 x 24 grid fully on or off,
// shown at 48 px. ponytail: the whole set (2.7 MB) is read once to draw a few icons; split it by first letter if
// that proves slow on the R1.
let mdiPaths = null, mdiAsked = false;
const mdiMade = new Map();    // icon name -> its address for --px
/** The address for --px of an icon such as 'mdi:floor-lamp', or '' when the name is not one, the set has not come, or it has no such icon. */
function mdiIcon(name) {
  if (!/^mdi:[a-z0-9-]+$/.test(name || '')) return '';
  if (!mdiPaths) {
    // a failed fetch is not tried again until the page is loaded again
    if (!mdiAsked) fetch(new URL('/assets/ui/mdi.json', location.origin)).then(r => r.json()).then(j => { mdiPaths = j; paint(); }).catch(() => {});
    mdiAsked = true;
    return '';
  }
  const n = name.slice(4);
  if (!Object.hasOwn(mdiPaths, n)) return '';
  if (!mdiMade.has(n)) mdiMade.set(n, `url("${pixels(mdiPaths[n])}")`);
  return mdiMade.get(n);
}
/** A PNG data address of the SVG path d: a cell is on when at least 110 of 255 of it is covered. */
function pixels(d) {
  const grid = Object.assign(document.createElement('canvas'), { width: 24, height: 24 }), g = grid.getContext('2d');
  g.fill(new Path2D(d));
  const img = g.getImageData(0, 0, 24, 24);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] >= 110 ? 255 : 0;
  g.putImageData(img, 0, 0);
  const big = Object.assign(document.createElement('canvas'), { width: 48, height: 48 }), b = big.getContext('2d');
  b.imageSmoothingEnabled = false;
  b.drawImage(grid, 0, 0, 48, 48);
  return big.toDataURL();
}
/** An entity's icon: the one set in Home Assistant, or its kind's (a light's by whether it is on). */
const entityIcon = x => mdiIcon(x.icon) || icon(KINDS[x.kind].icon[x.state === 'on' ? 1 : 0]);

/** Builds the open level's rows and breadcrumbs from scratch. Only on a change of level, or of what the level is made of. */
function build() {
  stops = []; rows = [];
  $('list').textContent = '';
  $('power').textContent = '';
  const x0 = thingNow();
  document.body.className = 'k-' + (houseLevel() ? 'house' : x0 ? KINDS[x0.kind].colour : KINDS[SECTION_KIND[path[1] || SHORTCUTS]].colour);
  $('list').classList.toggle('house', houseLevel());
  $('titlebar').classList.toggle('back', path.length > 1);
  if (houseLevel()) {
    areas.forEach(a => {
      const kind = KINDS[SECTION_KIND[a.id]];
      const b = part('main big k-' + kind.colour, () => openLevel(a.id), { go: true, px: true });
      addRow([b], () => {
        const r = room(a.id), n = onCount(r);
        fill(b, r.name, '', { on: n > 0, small: n ? n + ' on' : 'off', px: icon(kind.icon[n > 0 ? 1 : 0]) });
      });
    });
  }
  else if (path.length < 3) {
    // a heading above its rows (a room's name, or a kind of shortcut), when more than one has rows
    const head = x => x.head || x.room, xs = things(section()), heads = new Set(xs.map(head).filter(Boolean)).size > 1;
    xs.forEach((x, i) => {
      if (heads && head(x) && head(x) !== head(xs[i - 1] || {})) $('list').append(Object.assign(document.createElement('div'), { className: 'head', textContent: head(x) }));
      thingRow(x, () => thing(path[1] || SHORTCUTS, x.id), x => short(x.name, x.room));
    });
  } else {
    // a light's page: Power, the one stop; the tabs, by touch; then the visible setting, which the wheel changes
    const kind = KINDS[x0.kind], b = part('main k-' + kind.colour, () => kind.press(thingNow()), { px: true });
    addRow([b], () => {
      const x = thingNow();
      fill(b, 'Power', onWord(x), { on: x.state === 'on', away: x.state === 'unavailable', px: mdiIcon('mdi:power') });
      b.setAttribute('aria-pressed', x.state === 'on');
    }, $('power'));
    const settings = kind.settings(x0);
    $('tabs').textContent = '';
    $('tabs').hidden = settings.length < 2;
    settings.forEach(s => {
      const t = Object.assign(document.createElement('button'), { className: 'tab', textContent: s.name });
      t.setAttribute('role', 'tab');
      t.dataset.key = s.key;
      t.onclick = () => { t.blur(); tab = s.key; buildScale(); paint(); };
      $('tabs').append(t);
    });
    buildScale();
  }
  buildCrumbs();
  builtKey = levelKey();
  sel = clamp(selOf[here()] ?? 0, 0, Math.max(0, stops.length - 1));
  paint();
  moveTo(sel);
}
/** The scale of the visible setting: one segment for each step. */
function buildScale() {
  const s = SETTINGS[tab];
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
  if (!areas.length && ROOT === 'shortcuts') return 'Nothing to show yet. In Home Assistant, add the label expose-to-r1 to a scene, a script or a button.';
  if (!areas.length) return 'Nothing to show yet. In Home Assistant, add the label expose-to-r1 to a room, and to the lights and switches in it.'
    + (noArea ? ` ${noArea} labelled ${noArea > 1 ? 'things are' : 'thing is'} in a room without the label.` : '');
  return '';
}

/** Builds the level again if what it is made of changed; otherwise updates the rows in place. */
function draw() { if (levelKey() !== builtKey) build(); else paint(); }

/** Updates the text and classes of the open level's nodes. Creates no nodes. */
function paint() {
  const note = noteText(), open = path.length === 3;
  $('note').textContent = note;
  $('list').hidden = !!note || open;
  $('open').hidden = !!note || !open;
  $('title').textContent = levelName(path.length - 1);
  // how many are on, in the title bar of the first level and of a section; nothing when none is
  const onNow = path.length === 1 ? areas.reduce((n, a) => n + onCount(a), 0) : path.length === 2 ? onCount(section()) : 0;
  $('count').textContent = !note && onNow ? onNow + ' on' : '';
  rows.forEach(p => p());
  if (open && !note) paintOpen();
}
function paintOpen() {
  const s = SETTINGS[tab], x = thingNow(), word = s.says(x), at = s.index(x), level = !s.colour(0);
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
  [...$('tabs').children].forEach(t => { t.classList.toggle('at', t.dataset.key === tab); t.setAttribute('aria-selected', t.dataset.key === tab); });
}

/** One step of the visible setting: a tick, or a bump at an end. */
function stepOpen(dir) {
  r1.vibrate(SETTINGS[tab].step(thingNow(), dir) ? TICK_MS : BUMP_MS);
  paint();
}
$('minus').onclick = () => stepOpen(-1);
$('plus').onclick = () => stepOpen(1);
// a tap on the title bar, below the first level: up one level, as its box says
$('titlebar').onclick = () => { if (path.length > 1) up(); };

// ── the inputs. The wheel moves the outline in a list, and on a light's page changes the visible setting.
// A press does what the outlined thing says: on a light's page that is Power.
r1.on('wheel', e => {
  const dir = e.dir === 'down' ? 1 : -1;
  if (noteText()) { if (path.length === 1) r1.deck(dir > 0 ? 'next' : 'prev'); return; }
  if (path.length === 3) return stepOpen(e.dir === 'up' ? 1 : -1);
  const to = sel + dir;
  if (to >= 0 && to < stops.length) { moveTo(to); return r1.vibrate(TICK_MS); }
  // the first level is a page of the deck: past its ends the deck flips. Every list below it goes round.
  if (path.length === 1) return r1.deck(dir > 0 ? 'next' : 'prev');
  if (!stops.length) return;
  moveTo(dir > 0 ? 0 : stops.length - 1);
  r1.vibrate(BUMP_MS);
});
const unpress = () => document.querySelectorAll('.pressed').forEach(el => el.classList.remove('pressed'));
// "down" and "up" show the press at once: "press" itself comes about 0.3 s after the button is let go
r1.on('button', e => {
  if (e.type === 'down') stops[sel]?.el.classList.add('pressed');
  else if (e.type === 'up') unpress();
  else if (e.type === 'press' && !noteText()) stops[sel]?.run();
});
// a double press or a swipe to the right: up one level. On the first level the deck shows the clock.
r1.on('back', e => {
  unpress();
  if (path.length > 1) { up(); if (e) e.handled = true; }
  else if (!r1.inDeck) r1.home();
});

/**
 * Runs the checks of the logic that can break quietly, and writes "checks pass" or the first failure on
 * the screen. Commands go to a recorder, so the check never reaches the house.
 */
async function check() {
  const sent = [];
  r1.haSet = async (id, action, data) => { sent.push([id, action, data]); return { ok: true }; };
  r1.vibrate = r1.deck = r1.haWatch = () => {};
  const ok = (cond, what) => { if (!cond) throw new Error(what); };
  try {
    ok(matches({ state: 'on', brightness: 153 }, { state: 'on', brightness: 163 }), '64% agrees with 60%');
    ok(!matches({ state: 'on', brightness: 153 }, { state: 'on', brightness: 179 }), '70% does not agree with 60%');
    ok(!matches({ state: 'off' }, { state: 'on', brightness: 0 }), 'on does not agree with off');
    ok(matches({ state: 'on', hue: 5 }, { state: 'on', hue: 350 }), 'a hue agrees across 0 degrees');
    ok(!matches({ state: 'on', kelvin: 2700 }, { state: 'on', kelvin: 2900 }), '2900K does not agree with 2700K');

    const names = ['House', 'Living room', 'Corner light'], labels = cs => cs.map(c => c.label).join(' › ');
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
        { id: 'light.b', name: 'Shelf', state: 'on', brightness: 255, dims: true, modes: ['color_temp', 'hs'], kelvin: 3000, min_kelvin: 2000, max_kelvin: 6500 },
        { id: 'light.o', name: 'Ceiling', state: 'off', dims: false, modes: ['onoff'] },
        { id: 'switch.c', name: 'Fan', state: 'off' },
        { id: 'switch.e', name: 'Hub Timer ringing', state: 'off', of_device: true }] },
      { id: 'porch', name: 'Porch', entities: [{ id: 'light.p', name: 'Porch light', state: 'off', dims: true, modes: ['brightness'] }] }],
      shortcuts: [{ id: 'scene.d', name: 'Evening', state: 'unknown' }, { id: 'button.r', name: 'Ring', state: 'unknown' },
        { id: 'script.s', name: 'Next picture', state: 'off' }, { id: 'input_button.m', name: 'Movie night', state: 'unknown' }] });
    const wheel = dir => __r1emit('wheel', { dir }), buttons = () => [...$('list').querySelectorAll('button')];
    const last = () => sent[sent.length - 1], wait = () => new Promise(res => setTimeout(res, SEND_MS + 50));
    const reset = () => { Object.keys(pending).forEach(id => delete pending[id]); noAnswer.clear(); __r1emit('ha-areas', house0()); };
    latest = house0(); apply();
    ok(areas.map(a => a.id).join() === [LIGHTS, DEVICES].join() && stops.length === 2 && stops[0].el.textContent.includes('Lights'),
      'House has Lights first and Devices last, and no Scenes');
    ok(room(DEVICES).entities[0].id === 'switch.e' && !room(LIGHTS).entities.some(e => e.id === 'switch.e'),
      "a device's own switch is under Devices, the last row, and not in Lights");

    stops[0].run();                                   // Lights: All lights, Den: lamp, Shelf, Ceiling, Fan, Porch: light
    const heads = [...$('list').querySelectorAll('.head')];
    ok(heads.map(h => h.textContent).join() === 'Den,Porch' && !stops.some(s => s.el.classList.contains('head')), 'a room heading is not a stop');
    const tile = name => stops.findIndex(s => s.el.querySelector('.label').textContent === name);
    const lamp = tile('lamp'), shelf = tile('Shelf'), ceiling = tile('Ceiling'), fan = tile('Fan'), porch = tile('light');
    const word = i => stops[i].el.querySelector('.word').textContent;
    ok(lamp > 0 && shelf > 0 && porch > 0, 'a light is named without its room');
    moveTo(shelf); wheel('down');
    ok(sel === shelf + 1, 'a light is one stop: one click from a light that is on to the next row');

    const before = buttons();
    moveTo(porch);
    latest.areas[0].entities[0].state = 'on'; latest.areas[0].entities[0].brightness = 128; apply();
    ok(sel === porch && buttons().every((b, i) => b === before[i]), 'a report that turns on a light above the outline leaves the outline on the same tile');
    reset();
    stops[ceiling].el.click(); stops[fan].el.click();
    ok(sent.length === 2 && sent[0].join() === 'light.o,turn_on,[object Object]' && sent[1][0] === 'switch.c' && sent[1][1] === 'turn_on'
      && path.length === 2, 'a press on an on/off-only light, and on a switch, toggles it');
    apply();                                          // the house still reports them off
    ok(buttons().length === before.length && buttons().every((b, i) => b === before[i]), 'a press and a report change the rows in place');
    ok(stops[ceiling].el.classList.contains('on') && word(ceiling) === 'on', 'the row shows what was asked');

    stops[shelf].el.click();
    const tabs = () => [...$('tabs').children];
    ok(path.join('/') === 'house/+lights/light.b' && sent.length === 2, 'a press on a dimmable light opens its page and sends nothing');
    ok(!$('open').hidden && stops.length === 1 && stops[0].el.querySelector('.label').textContent === 'Power' && word(0) === 'on'
      && !$('tabs').hidden && tabs().map(t => t.textContent).join() === 'Brightness,Warmth,Colour'
      && $('tabs').querySelector('.at').textContent === 'Brightness' && $('value').textContent === '100%',
      'the page shows Power, the tabs the light offers, and Brightness');
    wheel('down'); await wait();
    ok(last()[0] === 'light.b' && last()[1] === 'turn_on' && last()[2].brightness_pct === 90, 'on the page a wheel step sends brightness');
    __r1emit('button', { type: 'press' });
    ok(last()[0] === 'light.b' && last()[1] === 'turn_off', 'on the page a press turns off a light that is on');
    let n = sent.length;
    tabs()[1].click();
    ok(tab === 'warmth' && $('tabs').querySelector('.at').textContent === 'Warmth' && $('value').getAttribute('aria-label') === 'Warmth'
      && sent.length === n, 'a tap on Warmth shows Warmth and sends nothing');
    wheel('up'); await wait();
    ok(sent.length === n + 1 && last()[0] === 'light.b' && last()[2].color_temp_kelvin > 3000, 'and the next wheel step sends color_temp_kelvin');
    latest = house0(); latest.areas[0].entities[1].modes = ['hs']; apply();
    ok(path.length === 3 && tab === 'bright' && tabs().length === 2 && $('value').getAttribute('aria-label') === 'Brightness',
      'a report that removes the visible setting falls back to the first tab');
    Object.assign(latest.areas[0].entities[1], { dims: false, modes: ['onoff'] }); apply();
    ok(path.join('/') === 'house/+lights' && sel === shelf && !stops[shelf].el.querySelector('.go'),
      'a report that leaves the open light with no settings goes up to the list, where it toggles');

    reset(); watch(); n = sent.length;
    stops[fan].el.click();
    ok(sent.length === n && word(fan) === 'on', 'a press before the first list is held, and the row shows what was asked');
    __r1emit('ha-areas', house0());
    ok(sent.length === n + 1 && last()[0] === 'switch.c' && last()[1] === 'turn_on', 'and goes out when the list arrives');
    watch(); stops[fan].el.click(); expireHeld();
    ok(sent.length === n + 1 && stops[fan].el.querySelector('.err').textContent === 'no answer', 'with no list in time the row says no answer and nothing is sent');

    reset(); latest.areas[0].entities[0].state = 'on'; apply(); n = sent.length;
    stops[0].el.click();
    ok(path.join('/') === 'house/+lights/all' && sent.length === n && stops.length === 1, 'All lights opens a page');
    __r1emit('button', { type: 'press' });
    ok(sent.slice(n).map(s => s[0] + ' ' + s[1]).join() === 'light.a turn_off,light.b turn_off', "All lights' Power turns every light off");

    ok(mdiIcon('mdi:Floor Lamp') === '' && mdiIcon('hass:lamp') === '' && mdiIcon('mdi:a/b') === ''
      && entityIcon({ id: 'light.x', kind: 'light', state: 'off', icon: 'mdi:bad name' }) === icon('lightbulb'),
      'an icon name that is not mdi: and letters, digits and hyphens is not used');

    latest = { areas: [], shortcuts: [], noArea: 2 }; apply();
    ok(path.join('/') === 'house' && noteText().startsWith('Nothing to show yet') && noteText().includes('2 labelled things'),
      'an empty house shows the hint');

    ROOT = 'shortcuts'; path = [ROOT]; latest = house0(); apply();
    ok([...$('list').querySelectorAll('.head')].map(h => h.textContent).join() === 'Scenes,Scripts,Buttons'
      && stops.length === 4 && stops.every(s => s.el.classList.contains('part')), 'Shortcuts has a heading for each kind, and a heading is not a stop');
    const rowsBefore = buttons(); n = sent.length;
    stops.forEach(s => s.el.click());
    ok(sent.slice(n).map(s => s[0] + ' ' + s[1]).join() === 'scene.d turn_on,script.s turn_on,input_button.m press,button.r press',
      'a scene and a script are turned on, a button is pressed');
    latest.shortcuts[0].state = new Date().toISOString(); apply();     // the house reports when the scene ran
    ok(stops.every((s, i) => word(i) === 'done' && !s.el.hasAttribute('aria-pressed')) && buttons().every((b, i) => b === rowsBefore[i]),
      'each shortcut says done, and its report changes the rows in place');

    // a script is "on" while it runs. script.s still says "done" from the press above
    const script = tile('Next picture'), err = i => stops[i].el.querySelector('.err').textContent;
    const report = state => { latest.shortcuts.find(e => e.id === 'script.s').state = state; apply(); };
    report('on');
    ok(word(script) === 'done', 'a script that was just pressed still says done when the house reports it running');
    n = sent.length; stops[script].el.click();
    ok(sent.length === n, 'a press on a script that is running sends nothing');
    report('off');
    ok(word(script) === 'done', 'and it says done when it ends');
    delete doneUntil['script.s']; report('on');
    ok(word(script) === 'running' && stops[script].el.classList.contains('live'), 'a script the house reports running says running');
    report('off');
    ok(word(script) === 'done', 'and done when it ends');

    RUNNING['script.s'] = 'waking the frame'; delete doneUntil['script.s']; paint(); n = sent.length;
    stops[script].el.click();
    ok(word(script) === 'waking the frame' && stops[script].el.classList.contains('doing') && sent.length === n + 1
      && last().slice(0, 2).join(' ') === 'script.s turn_on', 'a listed script says its text from the press');
    stops[script].el.click();
    ok(sent.length === n + 1, 'a second press sends nothing');
    pending['script.s'].until = 0; settle('script.s'); paint();
    ok(err(script) === 'no answer', 'with no report in time that it is running, a listed script says no answer');
    report('on');
    ok(word(script) === 'waking the frame' && err(script) === '', 'a late report that it is running clears no answer');
    report('off');
    ok(word(script) === 'done' && !stops[script].el.classList.contains('doing'), 'and it says done when it ends');
    stops[script].el.click();
    ok(word(script) === 'waking the frame' && sent.length === n + 2, 'pressed again while it says done, it says its text');
    report('on'); report('off'); delete doneUntil['script.s']; paint();
    watch(); n = sent.length; stops[script].el.click();
    ok(sent.length === n && word(script) === 'waking the frame', 'a press on a listed script before the first list is held');
    const busy = house0(); busy.shortcuts.find(e => e.id === 'script.s').state = 'on'; __r1emit('ha-areas', busy);
    ok(sent.length === n && word(script) === 'waking the frame', 'and is not sent when that list reports the script running');
    delete RUNNING['script.s'];
    latest = { areas: [], shortcuts: [] }; apply();
    ok(noteText().startsWith('Nothing to show yet') && noteText().includes('a scene, a script or a button'), 'an empty Shortcuts shows its hint');
    checkResult = 'checks pass';
  } catch (err) {
    checkResult = 'check failed: ' + err.message;
  }
  paint();
}

let front = !r1.inDeck, pausedAt = 0;     // in the home deck this page waits for 'resume'; opened by itself it starts at once
if (location.hash === '#check') check();
else {
  // in front: watch the house. Away (another page, or the screen off): stop, to save the battery.
  // Flipped to, or back after REST_MS: the first level, so a turn never changes a light on a screen nobody remembers opening.
  r1.on('resume', e => {
    front = true; unpress();
    const from = e?.from || 'back';
    if (from !== 'back' || Date.now() - pausedAt > REST_MS) house(from === 'next' ? Infinity : 0);
    watch();
  });
  // a hold shows Penguin Frog and pauses this page before any "up" arrives
  r1.on('pause', () => { front = false; pausedAt = Date.now(); unpress(); takeHeld(); forgetAsked(); r1.haUnwatch(); });
  setInterval(() => { if (front && problem) watch(); }, RETRY_MS);
  r1.deckPages(1, 0);
  build();
  if (front) watch();
}
