// r1.js: link between mini-apps and the R1 hardware.
// Include it in every mini-app with:
//   <script src="https://appassets.androidplatform.net/assets/r1.js"></script>
//
// Events:   r1.on('wheel',  e => e.dir)          // 'up' | 'down'
//           r1.on('button', e => e.type)         // 'down' | 'up' | 'press' | 'longpress' | 'cancel' (Camera: the press was the start of a double press)
//                                                // a double press of the side button is 'back', a triple press sleeps
//           r1.on('motion', e => e.kind, e.x...) // after r1.motion(true); kind 'accel' | 'gyro'
//           r1.on('back',   e => ...)            // back key, back swipe or double press, where the page takes it;
//                                                // on the home deck a page sets e.handled = true when it used it
// Actions:  r1.home(), r1.open(id), r1.vibrate(ms), r1.beep(), r1.speak(text, 'en-US'),
//           r1.motion(true|false), r1.apps(), r1.info()
// Camera/microphone: the standard navigator.mediaDevices.getUserMedia(...)
(function () {
  const N = window.R1Native;
  // On the R1: 1 CSS px = 1 screen pixel (480x640), so Figma values work 1:1.
  if (N) {
    let m = document.querySelector('meta[name=viewport]');
    if (!m) { m = document.createElement('meta'); m.name = 'viewport'; document.head.appendChild(m); }
    m.content = 'width=480, user-scalable=no';
  }
  const handlers = {};
  const saving = {}; let saveSeq = 0;
  const r1 = {
    native: !!N,
    on(type, fn) { (handlers[type] = handlers[type] || []).push(fn); return () => r1.off(type, fn); },
    off(type, fn) { handlers[type] = (handlers[type] || []).filter(f => f !== fn); },
    home() { N ? N.home() : (location.href = '/'); },
    open(id) { N && N.openApp(id); },
    // Gemini (free API tier): the key is kept encrypted by the launcher, never visible here
    geminiStatus() { return N ? JSON.parse(N.geminiStatus()) : { configured: false, model: '' }; },
    geminiSetup(key, model = '') { N && N.geminiSetup(String(key), String(model)); },
    geminiForget() { N && N.geminiForget(); },
    geminiAsk(body) {               // -> Promise<{ status, model, body }>
      return new Promise(res => {
        const id = (r1._gid = (r1._gid || 0) + 1);
        const f = e => { if (e.id === id) { r1.off('gemini', f); res(e); } };
        r1.on('gemini', f);
        N ? N.geminiAsk(id, JSON.stringify(body)) : res({ status: 0, body: '' });
      });
    },
    stopSpeaking() { N && N.stopSpeaking(); },
    // Penguin Frog (Home Assistant Assist): the address and the token are kept encrypted by the launcher.
    //   r1.captureHold(true); r1.assistStart() on button 'down', r1.assistStop() on 'up'
    //   r1.on('assist', e => e.state, e.heard, e.reply, e.message)
    //   state: 'connecting' | 'listening' | 'thinking' | 'speaking' | 'idle' | 'error'
    assistStatus() { return N ? JSON.parse(N.assistStatus()) : { configured: true, host: 'browser preview' }; },
    assistStart() { N ? N.assistStart() : fakeAssist('start'); },
    assistStop() { N ? N.assistStop() : fakeAssist('stop'); },
    assistCancel() { N ? N.assistCancel() : fakeAssist('cancel'); },
    assistForget() { N && N.assistForget(); },
    captureHold(on) { N && N.captureHold && N.captureHold(!!on); },
    // House and Shortcuts (Home Assistant areas): only what has the label expose_to_r1. The labelled lights and
    // switches of the labelled areas, and every scene, script and button that has the label itself, with or without
    // an area. The launcher only switches, runs or presses what the last list held, and keeps the address and the token.
    //   r1.haWatch(); r1.on('ha-areas', e => ...)   now and after every change, until r1.haUnwatch():
    //     e = { areas: [{ id, name, entities: [{ id, name, state, brightness (0-255), dims, modes (the light's colour
    //         modes), kelvin, min_kelvin, max_kelvin, hue (0-360), members (of a light group), icon,
    //         of_device (a switch that is one part of a device: House lists it under Devices) }] }],
    //         noArea (how many labelled lights and switches are in an area without the label, or in none),
    //         shortcuts: [{ id, name, state, icon }] (every labelled scene, script, button and input_button, by name) } | { error }
    //     icon is the one set in Home Assistant ('mdi:floor-lamp'), or null
    //     a scene's or button's state is when it last ran, or 'unknown'
    //     after an error the launcher has stopped watching: call r1.haWatch() again to retry
    //   r1.haSet(entityId, 'turn_on' | 'turn_off' | 'press', data) -> Promise<{ ok } | { error }>; a scene or script
    //     takes turn_on only, a button or input_button press only
    //     data, for a light being turned on: { brightness_pct: 1-100, color_temp_kelvin, hs_color: [hue, saturation] }
    haWatch() { N ? N.haWatch() : setTimeout(() => __r1emit('ha-areas', JSON.parse(JSON.stringify({ areas: fakeHouse, shortcuts: fakeShortcuts })))); },
    haUnwatch() { N && N.haUnwatch(); },
    haSet(entity, action, data = {}) {
      if (!N) return Promise.resolve(fakeSet(entity, action, data));
      return new Promise(res => {
        const id = Math.floor(Math.random() * 2e9);
        const off = r1.on('ha', e => { if (e.id === id) { off(); res(e); } });
        N.haSet(id, String(entity), String(action), JSON.stringify(data));
      });
    },
    // The home deck shows mini-apps as pages, one after the other (DECK in assets/home/index.html).
    // Inside one: r1.deck('next' | 'prev') flips when the wheel passes the page's end, and
    // r1.deckPages(count, index) says the page has pages of its own (House and Shortcuts are one page each).
    // The deck sends 'resume' ({ from: 'prev' | 'next' | 'back' }) when the page comes to the front and
    // 'pause' when it leaves. Outside the deck these do nothing.
    inDeck: inDeck(),
    deck(dir) { inDeck() && parent.deck.flip(dir); },
    deckPages(count, index) { inDeck() && parent.deck.pages(window, count, index); },
    showApps() { N && N.showApps && N.showApps(); },
    // Position: GPS on only while the page is open (the launcher stops it on pause / page change).
    //   r1.locStart(); r1.on('location', l => l.lat, l.lon, l.acc, l.alt, l.speed, l.bearing, l.sats...)
    locStart() { N && N.locStart && N.locStart(); },
    locStop() { N && N.locStop && N.locStop(); },
    location() { return N && N.location ? JSON.parse(N.location()) : { allowed: false }; },
    locFix(maxAgeMin = 30) {        // one-shot, low power -> Promise<{lat, lon...} | null>
      return new Promise(res => {
        if (!N || !N.locFix) return res(null);
        const id = 'f' + (r1._fid = (r1._fid || 0) + 1);
        const f = e => { if (e.id === id) { r1.off('location-fix', f); res(e.lat != null ? e : null); } };
        r1.on('location-fix', f); N.locFix(id, maxAgeMin);
      });
    },
    geoPhotos() { return N && N.geoPhotos ? N.geoPhotos() : false; },
    setGeoPhotos(on) { N && N.setGeoPhotos && N.setGeoPhotos(!!on); },
    heading(on) { N && N.heading && N.heading(!!on); },      // then r1.on('heading', e => e.deg)
    headingInfo() { return N && N.headingInfo ? JSON.parse(N.headingInfo()) : { magnetometer: false }; },
    speaking() { return N ? N.speaking() : false; },
    openDev() { N && N.openDev(); },
    vibrate(ms = 30) { N && N.vibrate(ms); },
    beep() { N && N.beep && N.beep(); },
    speak(text, lang = 'en-US') {
      if (N) N.speak(String(text), lang);
      else if (window.speechSynthesis) speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(text), { lang }));
    },
    motion(on = true) { N && N.motion(!!on); },
    apps() { return N ? JSON.parse(N.listApps()) : []; },
    info() { return N ? JSON.parse(N.info()) : {}; },
    buttonServiceActive() { return N ? N.buttonServiceActive() : false; },
    openAccessibilitySettings() { N && N.openAccessibilitySettings(); },
    openSettings() { N && N.openSettings(); },
    // notifications of the other apps (Gmail, Claude, ChatGPT...)
    // r1.on('notification', n => ...)  n = { key, pkg, app, title, text, time }
    // r1.on('notification-removed', n => n.key)
    notifications() { return N ? JSON.parse(N.notifications()) : []; },
    notificationAccess() { return N ? N.notificationAccess() : false; },
    dismissNotification(key) { N && N.dismissNotification(key); },
    dismissAllNotifications() { N && N.dismissAllNotifications(); },
    // Gmail directly (IMAP + app password). r1.on('gmail-status', s => ...)
    // s = { configured, email, connected, lastCheck, error }
    gmailStatus() { return N ? JSON.parse(N.gmailStatus()) : { configured: false }; },
    gmailSetup(email, appPassword) { N && N.gmailSetup(email, appPassword); },
    gmailForget() { N && N.gmailForget(); },
    // readable app name when Android only gives the package
    appName(pkg, name) {
      const known = { 'com.openai.chatgpt': 'ChatGPT', 'com.anthropic.claude': 'Claude', 'com.google.android.gm': 'Gmail',
        'com.whatsapp': 'WhatsApp', 'org.telegram.messenger': 'Telegram' };
      return (!name || name === pkg) && known[pkg] ? known[pkg] : (name || pkg);
    },
    appColor(pkg, name) {
      if (N && N.appColor) return N.appColor(pkg || '', name || '');
      let h = 0; for (const c of (pkg || name || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      return `hsl(${h % 360} 70% 60%)`;
    },
    // photos: saved in the R1 gallery (Pictures/<folder>) and shown at /photos/<folder>/<name>
    savePhoto(folder, name, dataUrl, description) {
      return N ? N.savePhotoMeta(folder, name, dataUrl.split(',')[1], description || '') : '';
    },
    // same, but the page does not wait: resolves with the saved path ('' = failed)
    savePhotoAsync(folder, name, base64, description) {
      if (!N || !N.savePhotoAsync) return Promise.resolve(N ? N.savePhotoMeta(folder, name, base64, description || '') : '');
      return new Promise(res => { const id = 's' + (++saveSeq); saving[id] = res; N.savePhotoAsync(folder, name, base64, description || '', id); });
    },
    sharePhoto(folder, name) { N && N.sharePhoto(folder, name); },
    // Storage
    freeSpace() { return N && N.freeSpace ? JSON.parse(N.freeSpace()) : null; },
    storageInfo() { return N && N.storageInfo ? JSON.parse(N.storageInfo()) : null; },
    clearCache() { return new Promise(res => { if (!N || !N.clearCache) return res({ freed: 0 }); const off = r1.on('storage', e => { off(); res(e); }); N.clearCache(); }); },
    oldPhotos(days) { return N && N.oldPhotos ? JSON.parse(N.oldPhotos(days)) : { count: 0, bytes: 0 }; },
    deleteOldPhotos(days) { return N && N.deleteOldPhotos ? JSON.parse(N.deleteOldPhotos(days)) : { count: 0, bytes: 0 }; },
    // Update over Wi-Fi (15 minutes, home network only)
    wifiUpdateStatus() { return N && N.wifiUpdateStatus ? JSON.parse(N.wifiUpdateStatus()) : null; },
    wifiUpdateSetHome() { return !!(N && N.wifiUpdateSetHome && N.wifiUpdateSetHome()); },
    wifiUpdateStart() { return N && N.wifiUpdateStart ? N.wifiUpdateStart() : 'not available'; },
    wifiUpdateStop() { N && N.wifiUpdateStop && N.wifiUpdateStop(); },
    captureBack(on) { N && N.captureBack && N.captureBack(!!on); },
    captureButton(on) { N && N.captureButton && N.captureButton(!!on); },
    shareTargets() { return N && N.shareTargets ? JSON.parse(N.shareTargets()) : []; },
    sharePhotoTo(folder, name, pkg, cls) { N && N.sharePhotoTo(folder, name, pkg, cls); },
    // Wi-Fi download page for other devices: { url, qr } or { error }
    startPhotoServer(folder) { return N ? JSON.parse(N.startPhotoServer(folder)) : { error: 'R1 only' }; },
    stopPhotoServer() { N && N.stopPhotoServer(); },
    photoServerState() { return N && N.photoServerState ? JSON.parse(N.photoServerState()) : { active: false }; },
    // { level: 0-100, charging: bool }
    battery() { return N ? JSON.parse(N.battery()) : { level: -1, charging: false }; },
    deletePhoto(folder, name) { return N ? N.deletePhoto(folder, name) : false; },
    photos(folder) { return N ? JSON.parse(N.listPhotos(folder)) : []; },
    openWifiSettings() { N && N.openWifiSettings(); },
    online() { return N ? N.online() : navigator.onLine; },
    // volume: stream 'music' (media) or 'notification' (notifications + ringtone) -> { level, max }
    volume(stream = 'music') { return N ? JSON.parse(N.volume(stream)) : { level: 7, max: 15 }; },
    setVolume(stream, level, beep = true) { return N ? JSON.parse(N.setVolume(stream, level | 0, !!beep)) : { level, max: 15 }; },
  };
  function inDeck() { try { return parent !== window && !!parent.deck; } catch (e) { return false; } }
  // In the Mac browser there is no hub: a sample house, so House and Shortcuts can be designed there.
  const fakeHouse = [
    { id: 'living_room', name: 'Living room', entities: [
      { id: 'light.lamp', name: 'Living room Lamp', state: 'on', brightness: 153, dims: true, modes: ['color_temp', 'hs'],
        kelvin: 2700, min_kelvin: 2000, max_kelvin: 6500, hue: 30, icon: 'mdi:floor-lamp' },
      { id: 'light.ceiling', name: 'Ceiling', state: 'off', brightness: null, dims: false },
      { id: 'switch.fan', name: 'Fan', state: 'off', brightness: null, dims: false },
      { id: 'switch.hub_timer_ringing', name: 'Penguin Frog Hub Timer ringing', state: 'off', brightness: null, dims: false, of_device: true } ] },
    { id: 'pond', name: 'Pond', entities: [
      { id: 'light.lily_pad', name: 'Lily pad', state: 'off', brightness: null, dims: true },
      { id: 'switch.fountain', name: 'Fountain', state: 'unavailable', brightness: null, dims: false } ] },
    { id: 'kitchen', name: 'Kitchen', entities: [
      { id: 'light.kitchen', name: 'Kitchen light', state: 'on', brightness: 255, dims: true, modes: ['color_temp'],
        kelvin: 4000, min_kelvin: 2700, max_kelvin: 6500 },
      { id: 'switch.kettle', name: 'Kettle', state: 'off', brightness: null, dims: false } ] },
  ];
  const fakeShortcuts = [{ id: 'scene.default', name: 'Default', state: 'unknown' }, { id: 'scene.goodnight', name: 'Goodnight', state: 'unknown' },
    { id: 'script.frame_next_picture', name: 'Frame: next picture', state: 'off', icon: 'mdi:skip-next' },
    { id: 'script.frame_previous_picture', name: 'Frame: previous picture', state: 'off', icon: 'mdi:skip-previous' },
    { id: 'script.frame_send_picture_to_phone', name: 'Frame: send the picture to my phone', state: 'off', icon: 'mdi:cellphone-arrow-down' },
    { id: 'script.frame_sync', name: 'Frame: sync with the album', state: 'off', icon: 'mdi:sync' },
    { id: 'input_button.movie_night', name: 'Movie night', state: 'unknown' }];
  const fakeActions = { light: ['turn_on', 'turn_off'], switch: ['turn_on', 'turn_off'], scene: ['turn_on'], script: ['turn_on'],
    button: ['press'], input_button: ['press'] };
  function fakeSet(entity, action, data) {
    const e = [...fakeHouse.flatMap(a => a.entities), ...fakeShortcuts].find(e => e.id === entity);
    const domain = entity.split('.')[0];
    if (!e || !(fakeActions[domain] || []).includes(action)) return { error: "Not one of the house's lights, switches or shortcuts" };
    if (domain === 'light' || domain === 'switch') e.state = action === 'turn_on' ? 'on' : 'off';
    else if (domain !== 'script') e.state = new Date().toISOString();
    // a script is on while it runs: the frame's long ones for a few seconds here, any other for a moment
    else { e.state = 'on'; setTimeout(() => { e.state = 'off'; r1.haWatch(); }, /next|previous|sync/.test(entity) ? 4000 : 300); }
    if (data.brightness_pct) e.brightness = data.brightness_pct * 2.55;
    if (data.color_temp_kelvin) e.kelvin = data.color_temp_kelvin;
    if (data.hs_color) e.hue = data.hs_color[0];
    r1.haWatch();
    return { ok: true };
  }
  // In the Mac browser there is no hub: play a sample command so the page can be designed there.
  let fakeTimers = [];
  function fakeAssist(what) {
    fakeTimers.forEach(clearTimeout); fakeTimers = [];
    const at = (ms, d) => fakeTimers.push(setTimeout(() => __r1emit('assist', Object.assign({ heard: '', reply: '' }, d)), ms));
    const heard = 'turn on the lights', reply = 'Ribbit. The lights are on.';
    if (what === 'start') at(0, { state: 'listening' });
    else if (what === 'cancel') at(0, { state: 'idle' });
    else { at(0, { state: 'thinking' }); at(700, { state: 'thinking', heard }); at(1500, { state: 'speaking', heard, reply }); at(4000, { state: 'idle', heard, reply }); }
  }
  window.__r1emit = (type, detail) => {
    if (type === 'photo-saved') { const f = saving[detail.id]; delete saving[detail.id]; f && f(detail.path); }
    for (const fn of handlers[type] || []) { try { fn(detail); } catch (e) { console.error(e); } }
  };
  // In the Mac browser (dev mode) simulate the controls from the keyboard:
  // arrow up/down = wheel, space = button, Escape = back.
  if (!N) {
    addEventListener('keydown', e => {
      if (e.key === 'ArrowUp') __r1emit('wheel', { dir: 'up' });
      else if (e.key === 'ArrowDown') __r1emit('wheel', { dir: 'down' });
      else if (e.key === ' ' && !e.repeat) { __r1emit('button', { type: 'down' }); }
      else if (e.key === 'Escape') __r1emit('back', {});
    });
    addEventListener('keyup', e => {
      if (e.key === ' ') { __r1emit('button', { type: 'up' }); __r1emit('button', { type: 'press' }); }
    });
  }
  window.r1 = r1;
})();

// pixel icon element: r1icon('cog', 62) -> <i class="px"> (needs ui.css)
window.r1icon = function (name, size) {
  const i = document.createElement('i');
  i.className = 'px';
  i.style.setProperty('--px', `url(https://appassets.androidplatform.net/assets/ui/icons/${name}.svg)`);
  if (size) i.style.setProperty('--px-size', size + 'px');
  return i;
};

// iPhone-style swipe left on a card: a short swipe shows a red X, a long one deletes.
// const w = r1swipe(card, () => remove()); list.appendChild(w)   (needs ui.css)
window.r1swipe = function (card, onDelete) {
  const wrap = document.createElement('div'); wrap.className = 'r1-sw';
  const del = document.createElement('button'); del.className = 'r1-sw-del'; del.setAttribute('aria-label', 'delete');
  del.innerHTML = '<i class="px" style="--px:url(https://appassets.androidplatform.net/assets/ui/icons/times.svg);--px-size:36px"></i>';
  wrap.append(del, card);
  const OPEN = 96;
  let x0 = 0, y0 = 0, dx = 0, base = 0, axis = null, id = null, moved = false;
  const set = (x, anim) => {
    card.style.transition = anim ? 'transform .22s ease-out' : 'none';
    card.style.transform = x ? `translateX(${x}px)` : '';
    del.style.opacity = Math.min(1, -x / OPEN);
    wrap.classList.toggle('swiping', x < 0);
  };
  const close = () => { base = 0; set(0, true); };
  const remove = () => {
    wrap.classList.add('swiping');
    card.style.transition = 'transform .2s ease-in'; card.style.transform = `translateX(${-wrap.offsetWidth - 20}px)`;
    del.style.transition = 'opacity .2s'; del.style.opacity = 0;
    setTimeout(() => {
      wrap.style.overflow = 'hidden'; card.style.visibility = 'hidden'; wrap.style.transition = 'height .18s ease, margin .18s ease'; wrap.style.height = wrap.offsetHeight + 'px';
      requestAnimationFrame(() => { wrap.style.height = '0px'; wrap.style.marginBottom = '-10px'; });
      setTimeout(() => onDelete(), 200);
    }, 200);
    window.r1 && r1.vibrate(20);
  };
  card.addEventListener('pointerdown', e => {
    if (e.clientX > innerWidth - 16) return;               // leave the screen edge to the system
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = 0; axis = null; moved = false;
  });
  card.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    const mx = e.clientX - x0, my = e.clientY - y0;
    if (!axis && Math.hypot(mx, my) > 10) {
      axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y';
      if (axis === 'x') card.setPointerCapture(id);
    }
    if (axis !== 'x') return;
    moved = true; e.preventDefault();
    dx = Math.min(0, base + mx);
    set(dx > 0 ? 0 : dx, false);
  });
  const up = e => {
    if (e.pointerId !== id) return; id = null;
    if (axis !== 'x') return;
    const w = wrap.offsetWidth;
    if (dx < -w * 0.55) remove();
    else if (dx < -OPEN / 2) { base = -OPEN; set(-OPEN, true); r1sw.open(close); }
    else close();
  };
  card.addEventListener('pointerup', up); card.addEventListener('pointercancel', up);
  // after a swipe, or while the X is showing, a tap only closes it
  wrap.addEventListener('click', e => {
    if (e.target.closest('.r1-sw-del')) return;
    if (moved || base) { e.stopImmediatePropagation(); e.preventDefault(); moved = false; if (base) close(); }
  }, true);
  del.onclick = e => { e.stopPropagation(); remove(); };
  return wrap;
};
// only one card open at a time
window.r1sw = { cur: null, open(fn) { if (this.cur && this.cur !== fn) this.cur(); this.cur = fn; } };
