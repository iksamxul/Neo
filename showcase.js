(() => {
  const root = document.documentElement;
  root.classList.add('js');

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => motionQuery.matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const spring = () => getComputedStyle(document.documentElement).getPropertyValue('--spring').trim() || 'cubic-bezier(0.22, 1, 0.36, 1)';
  const GLYPHS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789ZΞ:=+*<>';
  const glyph = () => GLYPHS[(Math.random() * GLYPHS.length) | 0];

  /* While the prologue is up, the page's own entrances wait for it. ------ */
  // Reveals, count-ups and decodes behind the boot screen would play unseen,
  // so they start from enterPage() instead.
  const inIntro = () => root.classList.contains('prologue');
  const starters = [];
  const whenIn = fn => { if (inIntro()) starters.push(fn); else fn(); };
  const mode = () => (root.classList.contains('mode-blue') ? 'blue' : 'red');

  /* Once-only reveal when something scrolls into view. ------------------- */
  const onceSeen = (els, fn, margin = '0px 0px -12% 0px') => {
    if (inIntro()) { starters.push(() => onceSeen(els, fn, margin)); return; }
    if (!('IntersectionObserver' in window)) { els.forEach(fn); return; }
    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        fn(entry.target);
      });
    }, { rootMargin: margin });
    els.forEach(el => io.observe(el));
  };

  /* Release and feature numbers come from generated data files. ---------- */
  const rel = window.NEO_RELEASE;
  if (rel) {
    $$('[data-rel="version"]').forEach(el => { el.textContent = rel.version; });
    const fill = (kind, part) => {
      if (!part) return;
      const cap = kind[0].toUpperCase() + kind.slice(1);
      const btn = $(`#dl${cap}Btn`);
      const size = $(`#dl${cap}Size`);
      const hash = $(`#dl${cap}Hash`);
      // rel.base is set only on the published site (the GitHub release); locally the files sit in ../release/.
      if (btn && part.file) btn.href = `${rel.base || '../release/'}${part.file}`;
      if (size && part.mb) size.textContent = `${part.mb} MB · ${kind === 'setup' ? '.exe' : '.zip'}`;
      if (hash && part.sha256) { hash.textContent = part.sha256; hash.title = part.sha256; }
    };
    fill('setup', rel.setup);
    fill('portable', rel.portable);
  }
  const feats = window.NEO_FEATURES;
  if (feats) {
    $$('[data-feature-total]').forEach(el => { el.textContent = feats.total; });
    $$('[data-feature-verified]').forEach(el => { el.textContent = feats.verified; });
    $$('[data-feature-count]').forEach(el => {
      const n = feats.sections?.[el.dataset.featureCount];
      if (n != null) el.textContent = n;
    });
  }

  /* Decode: letters cycle through phosphor glyphs, then land. ------------ */
  // Each element remembers its latest run, so a newer decode (a caption that
  // changed mid-way) stops the older one before it can restore stale text.
  const decodeRuns = new WeakMap();
  function decode(el) {
    if (el.dataset.decoded) return;
    el.dataset.decoded = '1';
    if (reduced()) return;
    const run = (decodeRuns.get(el) || 0) + 1;
    decodeRuns.set(el, run);
    const current = () => decodeRuns.get(el) === run;
    const original = el.innerHTML;
    const label = el.textContent.replace(/\s+/g, ' ').trim();
    const chars = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node => {
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(part); return; }
        const word = document.createElement('span');
        word.className = 'dw';
        [...part].forEach(c => {
          const ch = document.createElement('span');
          ch.className = 'ch is-g';
          ch.textContent = c;
          ch.dataset.g = glyph();
          word.append(ch);
          chars.push(ch);
        });
        frag.append(word);
      });
      node.replaceWith(frag);
    });
    el.setAttribute('aria-label', label);
    $$('.dw', el).forEach(w => w.setAttribute('aria-hidden', 'true'));
    const n = chars.length;
    const total = Math.min(1100, 380 + n * 22);
    const at = chars.map((_, i) => (i / n) * total * 0.7 + Math.random() * total * 0.3);
    const start = performance.now();
    let left = n;
    let frame = 0;
    const tick = now => {
      if (!current()) return;
      frame++;
      const t = now - start;
      for (let i = 0; i < n; i++) {
        const ch = chars[i];
        if (!ch.classList.contains('is-g')) continue;
        if (t >= at[i]) {
          ch.classList.remove('is-g');
          ch.classList.add('is-hit');
          left--;
        } else if (frame % 3 === 0) ch.dataset.g = glyph();
      }
      if (left > 0) requestAnimationFrame(tick);
      else setTimeout(() => {
        if (!current()) return;
        el.innerHTML = original;
        el.removeAttribute('aria-label');
      }, 720);
    };
    requestAnimationFrame(tick);
  }

  const heroTitle = $('#heroTitle');
  if (heroTitle) whenIn(() => setTimeout(() => decode(heroTitle), 120));
  onceSeen($$('[data-decode]').filter(el => el !== heroTitle), decode, '0px 0px -18% 0px');

  /* Gentle reveals for section content. ---------------------------------- */
  const revealables = $$('.block-head, .numbers, .story-step, .reel, .principles li, .tile, .bench, .terminal, .download');
  revealables.forEach(el => el.classList.add('reveal'));
  onceSeen(revealables, el => el.classList.add('is-in'), '0px 0px -8% 0px');
  // Stagger siblings that arrive together.
  $$('.bento .tile, .principles li').forEach((el, i) => el.style.setProperty('transition-delay', `${(i % 3) * 70}ms`));

  /* Numbers count up the first time they're seen. ------------------------ */
  function countUp(el) {
    const end = Number(el.dataset.count);
    if (!Number.isFinite(end)) return;
    const short = el.dataset.short;
    const fmt = v => short
      ? `${(v / 1e6).toFixed(2)}M`
      : Math.round(v).toLocaleString('en-US');
    if (reduced()) { el.textContent = short || fmt(end); return; }
    if (end === 0) {
      // Zero counts down, so it lands rather than just sitting there.
      let n = 9;
      const step = () => { el.textContent = String(n); if (n-- > 0) setTimeout(step, 70); };
      step();
      return;
    }
    const dur = 1300;
    const t0 = performance.now();
    const tick = now => {
      const p = clamp((now - t0) / dur, 0, 1);
      const e = 1 - Math.pow(1 - p, 4);
      el.textContent = p < 1 ? fmt(end * e) : (short || fmt(end));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  onceSeen($$('[data-count]'), countUp);

  /* Sliding pills: dock links, reel tabs, bench tabs. --------------------- */
  function placePill(host, target, { instant = false } = {}) {
    const pill = host.querySelector(':scope > .dock-pill, :scope > .reel-pill, :scope > .bench-pill');
    if (!pill) return;
    if (!target) { host.classList.remove('has-pill'); return; }
    const hr = host.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    const first = !host.classList.contains('has-pill');
    if (instant || first) host.classList.add('no-glide');
    // Hosts that scroll sideways (the reel tabs on a phone) carry the pill
    // with their content, so its place includes the scroll offset.
    pill.style.setProperty('--x', `${r.left - hr.left - host.clientLeft + host.scrollLeft}px`);
    pill.style.setProperty('--y', `${r.top - hr.top - host.clientTop + host.scrollTop}px`);
    pill.style.setProperty('--w', `${r.width}px`);
    pill.style.setProperty('--h', `${r.height}px`);
    host.classList.add('has-pill');
    if (instant || first) {
      pill.getBoundingClientRect();
      requestAnimationFrame(() => host.classList.remove('no-glide'));
    }
  }

  /* Dock: the pill marks the section you're in and follows your pointer. */
  const dock = $('.dock');
  const dockLinks = $('#dockLinks');
  const navLinks = dockLinks ? $$('a[data-nav]', dockLinks) : [];
  let currentNav = null;
  let hoverNav = null;
  const syncDock = () => {
    navLinks.forEach(a => a.classList.toggle('is-active', a === currentNav));
    placePill(dockLinks, hoverNav || currentNav);
  };
  navLinks.forEach(a => {
    a.addEventListener('pointerenter', () => { hoverNav = a; syncDock(); });
    a.addEventListener('focus', () => { hoverNav = a; syncDock(); });
    a.addEventListener('blur', () => { hoverNav = null; syncDock(); });
  });
  dockLinks?.addEventListener('pointerleave', () => { hoverNav = null; syncDock(); });
  const sections = navLinks.map(a => $(`#${a.dataset.nav}`)).filter(Boolean);
  const updateNav = () => {
    const mid = innerHeight * 0.4;
    let found = null;
    sections.forEach(sec => {
      const r = sec.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) found = sec;
    });
    const next = found ? navLinks.find(a => a.dataset.nav === found.id) : null;
    if (next !== currentNav) { currentNav = next; syncDock(); }
    dock?.classList.toggle('is-scrolled', scrollY > 20);
  };

  /* Hero: the window tips back, then flattens as it rises into view. ------ */
  const stage = $('#heroStage');
  let tiltNow = null;
  let tiltGoal = 0;
  let tiltRaf = 0;
  let tiltLast = 0;
  const measureTilt = () => {
    if (!stage) return;
    const r = stage.getBoundingClientRect();
    tiltGoal = clamp((innerHeight - r.top) / (innerHeight * 0.7), 0, 1);
    if (tiltNow == null || reduced()) {
      tiltNow = reduced() ? 1 : tiltGoal;
      stage.style.setProperty('--p', tiltNow.toFixed(4));
      return;
    }
    if (!tiltRaf) { tiltLast = performance.now(); tiltRaf = requestAnimationFrame(stepTilt); }
  };
  const stepTilt = now => {
    const dt = Math.min(64, now - tiltLast);
    tiltLast = now;
    tiltNow += (tiltGoal - tiltNow) * (1 - Math.exp(-dt / 90));
    if (Math.abs(tiltGoal - tiltNow) < 0.0008) tiltNow = tiltGoal;
    stage.style.setProperty('--p', tiltNow.toFixed(4));
    tiltRaf = tiltNow === tiltGoal ? 0 : requestAnimationFrame(stepTilt);
  };

  /* Story: the step crossing the middle of the screen picks the frame. ---- */
  const steps = $$('.story-step');
  const frames = $$('.story-frames img');
  const storyFill = $('#storyFill');
  const frameHost = $('.story-frames');
  let storyIndex = 0;
  let scan = null;
  if (frameHost) {
    scan = document.createElement('i');
    scan.className = 'scan';
    frameHost.append(scan);
  }
  const showStep = i => {
    if (i === storyIndex) return;
    storyIndex = i;
    steps.forEach((s, j) => s.classList.toggle('is-active', j === i));
    frames.forEach((f, j) => f.classList.toggle('is-active', j === i));
    storyFill?.style.setProperty('--fill', ((i + 1) / steps.length).toFixed(4));
    if (scan && !reduced()) {
      scan.getAnimations().forEach(a => a.cancel());
      scan.animate([
        { transform: 'translateY(-100%)', opacity: 0 },
        { opacity: 1, offset: 0.15 },
        { transform: `translateY(${frameHost.clientHeight}px)`, opacity: 0.2 }
      ], { duration: 720, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' });
    }
  };
  storyFill?.style.setProperty('--fill', (1 / Math.max(1, steps.length)).toFixed(4));
  const updateStory = () => {
    if (!steps.length) return;
    const mid = innerHeight * 0.5;
    let best = 0;
    let bestDist = Infinity;
    steps.forEach((s, i) => {
      const r = s.getBoundingClientRect();
      const d = Math.abs(r.top + r.height / 2 - mid);
      if (d < bestDist) { bestDist = d; best = i; }
    });
    showStep(best);
  };

  /* Chapters: the story has seven, and the marker follows the one you're in. */
  const CHAPTERS = [['top', 'The noise'], ['inside', 'Inside'], ['motion', 'Physics'], ['features', 'The ledger'], ['try', 'Hands on'], ['engine', 'Off the grid'], ['download', 'Your copy']];
  const hud = $('#hud');
  const hudNo = $('#hudNo');
  const hudName = $('#hudName');
  const hudFill = $('#hudFill');
  let hudIndex = -1;
  function updateHud() {
    if (!hud || inIntro() || mode() !== 'red') return;
    const line = innerHeight * 0.45;
    let idx = 0;
    CHAPTERS.forEach(([id], i) => {
      const el = document.getElementById(id);
      if (el && el.getBoundingClientRect().top <= line) idx = i;
    });
    const max = root.scrollHeight - innerHeight;
    hudFill?.style.setProperty('--fill', (max > 0 ? clamp(scrollY / max, 0, 1) : 0).toFixed(4));
    if (idx === hudIndex) return;
    hudIndex = idx;
    hudNo.textContent = String(idx + 1).padStart(2, '0');
    hudName.textContent = CHAPTERS[idx][1];
    delete hudName.dataset.decoded;
    decode(hudName);
    hud.dataset.chapter = CHAPTERS[idx][0];
  }

  /* Rain: phosphor glyphs falling behind the page. ----------------------- */
  const rain = (() => {
    const canvas = $('#rain');
    if (!canvas || reduced()) return { rush() {}, pulse() {}, pause() {} };
    const ctx = canvas.getContext('2d');
    const cell = 18;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let cols = 0;
    let drops = [];
    let speed = [];
    let rushAmt = 0;
    let pointerX = -1e4;
    let bursts = [];
    let last = 0;
    let paused = false;
    const resize = () => {
      dpr = Math.min(2, devicePixelRatio || 1);
      w = innerWidth;
      h = innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `15px "Geist Mono", ui-monospace, monospace`;
      ctx.textBaseline = 'top';
      cols = Math.ceil(w / cell);
      drops = Array.from({ length: cols }, () => (Math.random() < 0.5 ? Math.random() * -60 : Math.random() * (h / cell)));
      speed = Array.from({ length: cols }, () => 0.35 + Math.random() * 0.55);
      ctx.fillStyle = '#050706';
      ctx.fillRect(0, 0, w, h);
    };
    const draw = now => {
      requestAnimationFrame(draw);
      if (paused || document.hidden || now - last < 33) return;
      last = now;
      ctx.fillStyle = 'rgba(5, 7, 6, 0.14)';
      ctx.fillRect(0, 0, w, h);
      rushAmt *= 0.9;
      bursts = bursts.filter(b => now - b.at < 900);
      for (let i = 0; i < cols; i++) {
        const x = i * cell;
        const y = drops[i] * cell;
        if (y > -cell && y < h) {
          let glow = 0;
          const near = Math.abs(x - pointerX);
          if (near < 140) glow = Math.max(glow, 1 - near / 140);
          bursts.forEach(b => {
            const d = Math.abs(x - b.x);
            if (d < 220) glow = Math.max(glow, (1 - d / 220) * (1 - (now - b.at) / 900));
          });
          ctx.fillStyle = glow > 0.2 ? `rgba(200, 255, 224, ${0.55 + glow * 0.45})` : 'rgba(170, 255, 205, 0.6)';
          ctx.fillText(glyph(), x, y);
          ctx.fillStyle = `rgba(46, 232, 124, ${0.28 + glow * 0.5})`;
          ctx.fillText(glyph(), x, y - cell);
        }
        drops[i] += speed[i] * (1 + rushAmt);
        if (drops[i] * cell > h + cell * 8 && Math.random() > 0.975) drops[i] = Math.random() * -20;
      }
    };
    resize();
    addEventListener('resize', resize);
    addEventListener('pointermove', e => { pointerX = e.clientX; }, { passive: true });
    requestAnimationFrame(draw);
    return {
      rush(amount) { rushAmt = Math.max(rushAmt, Math.min(2.4, amount)); },
      pulse(x) { bursts.push({ x, at: performance.now() }); },
      pause(on) { paused = on; }
    };
  })();

  // The rain is strongest at the top and settles behind the content.
  const rainEl = $('#rain');
  let lastY = scrollY;
  const onScroll = () => {
    const dy = Math.abs(scrollY - lastY);
    lastY = scrollY;
    rain.rush(dy / 40);
    // Blue keeps the rain in the background; red lets it run.
    const quiet = mode() === 'blue' ? 0.55 : 1;
    rainEl?.style.setProperty('--rain-o', String(clamp(0.55 - scrollY / 2400, 0.2, 0.55) * quiet));
    updateNav();
    measureTilt();
    updateStory();
    updateHud();
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { measureTilt(); updateNav(); syncDock(); }, { passive: true });
  onScroll();

  // Pressing a primary button sends a pulse through the rain above it.
  document.addEventListener('pointerdown', e => {
    const btn = e.target.closest('.btn, .reel-tabs button, .bench-tab, .genre');
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    rain.pulse(r.left + r.width / 2);
  });

  /* Tiles: a light follows the pointer. ---------------------------------- */
  $$('.tile').forEach(tile => {
    tile.addEventListener('pointermove', e => {
      const r = tile.getBoundingClientRect();
      tile.style.setProperty('--mx', `${e.clientX - r.left}px`);
      tile.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });

  /* Motion reel ----------------------------------------------------------- */
  const reelTabs = $('#reelTabs');
  const video = $('#reelVideo');
  const reelPlay = $('#reelPlay');
  const reelCaption = $('#reelCaption');
  const CLIPS = {
    dock: 'The page pill springs between tabs.',
    hero: 'Flick the featured title and it carries the speed.',
    sheet: 'Details grow out of the poster. Pull down to let go.',
    menus: 'Menus grow from the click; a highlight glides between rows.',
    player: 'Previews, A–B repeat and controls that spring into place.',
    settings: 'Switches stretch as you press. Thumbs slide to your choice.',
    quicklook: 'Space peeks at a title; the card grows out of the poster.',
    touches: 'Cards lean to the pointer. Saves pop. Toasts flick away.'
  };
  let reelVisible = false;
  const tryPlay = () => {
    if (!video) return;
    if (reduced()) { reelPlay.hidden = false; return; }
    const p = video.play();
    if (p) p.then(() => { reelPlay.hidden = true; }, () => { reelPlay.hidden = false; });
  };
  const setClip = (name, { focus = false } = {}) => {
    const tab = $(`[data-clip="${name}"]`, reelTabs);
    if (!tab || !video) return;
    $$('[role="tab"]', reelTabs).forEach(t => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    if (focus) tab.focus({ preventScroll: true });
    if (reelTabs.scrollWidth > reelTabs.clientWidth) {
      const left = tab.offsetLeft - (reelTabs.clientWidth - tab.offsetWidth) / 2;
      reelTabs.scrollTo({ left, behavior: reduced() ? 'auto' : 'smooth' });
    }
    placePill(reelTabs, tab);
    if (reelCaption) {
      reelCaption.textContent = CLIPS[name] || '';
      delete reelCaption.dataset.decoded;
      decode(reelCaption);
    }
    video.setAttribute('aria-label', `Neo: ${CLIPS[name] || name}`);
    video.poster = `./assets/motion-${name}.jpg`;
    video.src = `./assets/motion-${name}.mp4`;
    if (!reduced()) video.animate([{ opacity: 0.2, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 420, easing: 'ease-out' });
    if (reelVisible) tryPlay();
  };
  if (reelTabs) {
    reelTabs.addEventListener('click', e => {
      const tab = e.target.closest('[data-clip]');
      if (tab) setClip(tab.dataset.clip);
    });
    reelTabs.addEventListener('keydown', e => {
      const tabs = $$('[role="tab"]', reelTabs);
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      const next = e.key === 'ArrowRight' ? tabs[(i + 1) % tabs.length] : e.key === 'ArrowLeft' ? tabs[(i - 1 + tabs.length) % tabs.length] : null;
      if (next) { e.preventDefault(); setClip(next.dataset.clip, { focus: true }); }
    });
    $$('[role="tab"]', reelTabs).forEach(t => { t.tabIndex = t.getAttribute('aria-selected') === 'true' ? 0 : -1; });
    requestAnimationFrame(() => placePill(reelTabs, $('[aria-selected="true"]', reelTabs), { instant: true }));
  }
  reelPlay?.addEventListener('click', () => {
    video.play().then(() => { reelPlay.hidden = true; }, () => {});
  });
  video?.addEventListener('pause', () => { if (reelVisible && !video.ended) reelPlay.hidden = false; });
  video?.addEventListener('play', () => { reelPlay.hidden = true; });
  if (video && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      reelVisible = entry.isIntersecting;
      if (reelVisible) tryPlay();
      else video.pause();
    }, { threshold: 0.35 }).observe(video);
  }

  /* Bento demos, each running only while its tile is on screen. ---------- */
  const loops = new Map();
  const runWhileSeen = (tile, start) => {
    if (!tile || reduced() || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(([entry]) => {
      tile.classList.toggle('is-on', entry.isIntersecting);
      if (entry.isIntersecting && !loops.has(tile)) loops.set(tile, start());
      else if (!entry.isIntersecting && loops.has(tile)) { loops.get(tile)(); loops.delete(tile); }
    }, { threshold: 0.25 }).observe(tile);
  };

  // Player: the head loops between A (20%) and B (45%), the preview rides along.
  const scrub = $('.demo-scrub');
  runWhileSeen(scrub?.closest('.tile'), () => {
    let raf = 0;
    const t0 = performance.now();
    const step = now => {
      const cycle = ((now - t0) / 2600) % 1;
      scrub.style.setProperty('--t', (0.2 + cycle * 0.25).toFixed(4));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  });

  // Library: the stats count up when the tile arrives.
  onceSeen($$('[data-demo-count]'), el => {
    el.dataset.count = el.dataset.demoCount;
    countUp(el);
  });

  // Browsing: a focused title is dismissed, the row closes up, then it returns.
  const posters = $$('#demoRow .poster');
  runWhileSeen($('#demoRow')?.closest('.tile'), () => {
    let i = 0;
    let timers = [];
    const cycle = () => {
      const p = posters[1 + (i++ % 3)];
      p.classList.add('is-focus');
      timers.push(setTimeout(() => { p.classList.remove('is-focus'); p.classList.add('is-gone'); }, 900));
      timers.push(setTimeout(() => p.classList.remove('is-gone'), 2600));
    };
    cycle();
    const id = setInterval(cycle, 3600);
    return () => { clearInterval(id); timers.forEach(clearTimeout); posters.forEach(p => p.classList.remove('is-focus', 'is-gone')); };
  });

  // Settings: the size thumb moves through 90, 100, 110 and 125%.
  const seg = $('.demo-seg');
  const segOpts = seg ? $$('i', seg) : [];
  const setSeg = i => {
    seg.style.setProperty('--i', String(i));
    segOpts.forEach((o, j) => o.classList.toggle('is-on', j === i));
  };
  if (seg) setSeg(1);
  runWhileSeen(seg?.closest('.tile'), () => {
    const order = [2, 3, 1, 0, 1];
    let k = 0;
    const id = setInterval(() => setSeg(order[k++ % order.length]), 1500);
    return () => clearInterval(id);
  });

  // Live: PageUp to change channel, shown as the number decoding upward.
  const channel = $('.demo-channel b');
  runWhileSeen(channel?.closest('.tile'), () => {
    let n = 4;
    const id = setInterval(() => {
      n = n >= 128 ? 1 : n + 1;
      channel.textContent = String(n).padStart(2, '0');
      delete channel.dataset.decoded;
      decode(channel);
    }, 2200);
    return () => clearInterval(id);
  });

  // Search: the query types itself, the list narrows, then starts over.
  const caret = $('.demo-caret');
  const results = $$('.demo-search li');
  runWhileSeen(caret?.closest('.tile'), () => {
    const word = 'inter';
    let timers = [];
    const run = () => {
      caret.textContent = '';
      results.forEach(li => li.classList.add('is-out'));
      [...word].forEach((c, i) => timers.push(setTimeout(() => {
        caret.textContent += c;
        if (i >= 2) results.forEach((li, j) => timers.push(setTimeout(() => li.classList.remove('is-out'), j * 90)));
      }, 400 + i * 170)));
    };
    run();
    const id = setInterval(run, 4200);
    return () => { clearInterval(id); timers.forEach(clearTimeout); caret.textContent = word; results.forEach(li => li.classList.remove('is-out')); };
  });

  /* Try it: a working slice of Neo. -------------------------------------- */
  const benchBody = $('#benchBody');
  const benchTabs = $('.bench-tabs');
  const benchStatus = $('#benchStatus');
  const ICON_PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const ICON_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  const ICON_SHUFFLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h3.5c4 0 5 10 9 10H21 M3 17h3.5c1.6 0 2.7-1.6 3.6-3.6 M13.9 9.6C14.8 8 15.9 7 17.5 7H21 M18 4l3 3-3 3 M18 14l3 3-3 3"/></svg>';
  const TITLES = [
    { art: 'streetfighter', name: 'Street Fighter', year: 2026, genres: ['Action'] },
    { art: 'odyssey', name: 'The Odyssey', year: 2026, genres: ['Adventure', 'Drama'] },
    { art: 'spiderman', name: 'Spider-Man: Brand New Day', year: 2026, genres: ['Action'] },
    { art: 'hailmary', name: 'Project Hail Mary', year: 2026, genres: ['Sci-Fi', 'Drama'] },
    { art: 'demonslayer', name: 'Demon Slayer', year: 2025, genres: ['Animation', 'Action'] },
    { art: 'breakingbad', name: 'Breaking Bad', year: 2008, genres: ['Crime', 'Drama'] },
    { art: 'wildrobot', name: 'The Wild Robot', year: 2024, genres: ['Animation', 'Sci-Fi'] },
    { art: 'f1', name: 'F1', year: 2025, genres: ['Drama', 'Action'] },
    { art: 'frieren', name: 'Frieren', year: 2023, genres: ['Animation', 'Adventure'] },
    { art: 'shawshank', name: 'The Shawshank Redemption', year: 1994, genres: ['Drama', 'Crime'] },
    { art: 'godfather', name: 'The Godfather', year: 1972, genres: ['Crime', 'Drama'] },
    { art: 'wire', name: 'The Wire', year: 2002, genres: ['Crime', 'Drama'] }
  ];
  const GENRES = ['All', 'Drama', 'Action', 'Crime', 'Animation', 'Sci-Fi'];
  const saved = new Set();
  let genre = 'All';

  const flip = (els, change) => {
    const before = new Map(els.map(el => [el, el.hidden ? null : el.getBoundingClientRect()]));
    change();
    if (reduced()) return;
    const ease = spring();
    els.forEach(el => {
      if (el.hidden) return;
      const a = before.get(el);
      const b = el.getBoundingClientRect();
      if (!a) {
        el.animate([{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'none' }], { duration: 480, easing: ease });
        return;
      }
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 620, easing: ease });
    });
  };

  const discover = () => {
    benchBody.innerHTML = `
      <div class="bench-row" role="group" aria-label="Genre">
        ${GENRES.map(g => `<button type="button" class="genre" data-genre="${g}" aria-pressed="${g === genre}">${g}</button>`).join('')}
        <button type="button" class="surprise" data-surprise>${ICON_SHUFFLE}Surprise me</button>
      </div>
      <div class="bench-grid">
        ${TITLES.map((t, i) => `<div class="bench-card ${saved.has(i) ? 'is-saved' : ''}" data-i="${i}" ${genre === 'All' || t.genres.includes(genre) ? '' : 'hidden'}>
          <div class="bench-art"><img src="./assets/art-${t.art}.jpg" alt="" loading="lazy">
            <button type="button" class="bench-save" data-save="${i}" aria-pressed="${saved.has(i)}" aria-label="${saved.has(i) ? 'Remove' : 'Save'} ${t.name}">${saved.has(i) ? ICON_CHECK : ICON_PLUS}</button>
          </div>
          <span class="bench-name"><span>${t.name}</span><span>${t.year}</span></span>
        </div>`).join('')}
      </div>
      <p class="bench-note">A slice of Discover with twelve titles. Neo itself searches 1.52 million, offline.</p>`;
    benchStatus.textContent = `${TITLES.filter(t => genre === 'All' || t.genres.includes(genre)).length} of 12 shown · 1,520,047 indexed`;
  };

  const benchClick = e => {
    const g = e.target.closest('[data-genre]');
    if (g) {
      genre = g.dataset.genre;
      const cards = $$('.bench-card', benchBody);
      $$('[data-genre]', benchBody).forEach(b => b.setAttribute('aria-pressed', String(b === g)));
      flip(cards, () => cards.forEach(c => { c.hidden = !(genre === 'All' || TITLES[c.dataset.i].genres.includes(genre)); }));
      benchStatus.textContent = `${cards.filter(c => !c.hidden).length} of 12 shown · 1,520,047 indexed`;
      return;
    }
    const s = e.target.closest('[data-save]');
    if (s) {
      const i = Number(s.dataset.save);
      const on = !saved.has(i);
      if (on) saved.add(i); else saved.delete(i);
      const card = s.closest('.bench-card');
      card.classList.toggle('is-saved', on);
      s.setAttribute('aria-pressed', String(on));
      s.setAttribute('aria-label', `${on ? 'Remove' : 'Save'} ${TITLES[i].name}`);
      s.innerHTML = on ? ICON_CHECK : ICON_PLUS;
      if (on && !reduced()) s.animate([{ transform: 'scale(0.6)' }, { transform: 'scale(1.18)', offset: 0.5 }, { transform: 'none' }], { duration: 460, easing: spring() });
      benchStatus.textContent = `${saved.size} saved to Library`;
      return;
    }
    if (e.target.closest('[data-surprise]')) {
      const cards = $$('.bench-card:not([hidden])', benchBody);
      const pick = cards[(Math.random() * cards.length) | 0];
      cards.forEach(c => c.classList.remove('is-lit'));
      if (!pick) return;
      pick.classList.add('is-lit');
      pick.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
      if (!reduced()) $('.bench-art', pick).animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'none' }], { duration: 520, easing: spring() });
      benchStatus.textContent = `Surprise: ${TITLES[pick.dataset.i].name}`;
      setTimeout(() => pick.classList.remove('is-lit'), 2400);
    }
  };

  const EPISODES = [
    ['The Signal', 'A faint broadcast reaches a coastal town, and only one person can hear it.', '52m'],
    ['Static', 'The signal starts repeating a name nobody admits to knowing.', '49m'],
    ['Lantern Room', 'An old lighthouse keeper keeps a log that ends mid-sentence.', '55m'],
    ['Northbound', 'Two strangers share a night train and the same destination.', '47m'],
    ['Glass House', 'Everyone in the house can see out. No one can see in.', '51m'],
    ['Afterlight', 'The broadcast stops, and the town finally hears what it was saying.', '58m']
  ];
  const watched = new Set([0, 1]);
  let shield = true;
  const episodes = () => {
    benchBody.innerHTML = `
      <div class="bench-row">
        <label class="toggle"><input type="checkbox" id="benchShield" ${shield ? 'checked' : ''}> Spoiler shield</label>
      </div>
      <div class="ep-list ${shield ? 'is-shielded' : ''}" id="benchEps">
        ${EPISODES.map(([t, d, m], i) => `<div class="ep ${watched.has(i) ? 'is-watched' : ''}">
          <button type="button" class="ep-num" data-ep="${i}" aria-pressed="${watched.has(i)}" aria-label="Episode ${i + 1}, ${watched.has(i) ? 'watched' : 'not watched'}">${watched.has(i) ? ICON_CHECK : String(i + 1).padStart(2, '0')}</button>
          <div><strong>${t}</strong><p>${d}</p></div>
          <span class="ep-time">${m}</span>
        </div>`).join('')}
      </div>
      <p class="bench-note">An invented season. With the shield on, descriptions stay blurred until you point at one. Tap a number to mark it watched.</p>`;
    benchStatus.textContent = `${watched.size} of ${EPISODES.length} watched`;
  };
  const episodesClick = e => {
    const b = e.target.closest('[data-ep]');
    if (!b) return;
    const i = Number(b.dataset.ep);
    const on = !watched.has(i);
    if (on) watched.add(i); else watched.delete(i);
    b.closest('.ep').classList.toggle('is-watched', on);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', `Episode ${i + 1}, ${on ? 'watched' : 'not watched'}`);
    b.innerHTML = on ? ICON_CHECK : String(i + 1).padStart(2, '0');
    if (on && !reduced()) b.animate([{ transform: 'scale(0.7)' }, { transform: 'scale(1.15)', offset: 0.5 }, { transform: 'none' }], { duration: 420, easing: spring() });
    benchStatus.textContent = `${watched.size} of ${EPISODES.length} watched`;
  };

  // Morpheus, simulated: what a stream load tends to attempt, stopped.
  const KINDS = [
    ['pop-up', 'Pop-up window closed before it opened'],
    ['redirect', 'Redirect away from the stream stopped'],
    ['ad', 'Ad request blocked by filter list'],
    ['tracker', 'Tracking request blocked'],
    ['ad', 'Ad frame removed from the page'],
    ['redirect', 'New-tab redirect stopped'],
    ['tracker', 'Fingerprinting script blocked'],
    ['pop-up', 'Pop-under window closed']
  ];
  let shieldTimer = 0;
  const shieldView = () => {
    benchBody.innerHTML = `
      <div class="shield">
        <div class="shield-counts">
          <div><b data-k="pop-up">0</b><span>pop-ups</span></div>
          <div><b data-k="redirect">0</b><span>redirects</span></div>
          <div><b data-k="ad">0</b><span>ad requests</span></div>
          <div><b data-k="tracker">0</b><span>trackers</span></div>
          <button type="button" class="replay" data-replay>Load again</button>
        </div>
        <ol class="shield-log" id="shieldLog" aria-label="Morpheus log"></ol>
      </div>
      <p class="bench-note">A simulated stream load. Real counts depend on the stream. Morpheus runs 17 filter lists in its own session.</p>`;
    runShield();
  };
  const runShield = () => {
    clearTimeout(shieldTimer);
    const log = $('#shieldLog');
    if (!log) return;
    log.innerHTML = '';
    const counts = { 'pop-up': 0, redirect: 0, ad: 0, tracker: 0 };
    $$('[data-k]', benchBody).forEach(b => { b.textContent = '0'; });
    let n = 0;
    const total = 22;
    const step = () => {
      if (!log.isConnected) return;
      const [kind, text] = KINDS[(Math.random() * KINDS.length) | 0];
      counts[kind]++;
      const b = $(`[data-k="${kind}"]`, benchBody);
      b.textContent = String(counts[kind]);
      if (!reduced()) b.animate([{ color: '#c9ffe0', textShadow: '0 0 16px rgba(46,232,124,.9)' }, { color: 'inherit', textShadow: 'none' }], { duration: 500 });
      const li = document.createElement('li');
      const ms = String(120 + n * 37).padStart(4, '0');
      li.innerHTML = `<b>+${ms}ms</b><span>${text}</span>`;
      log.append(li);
      while (log.children.length > 14) log.firstElementChild.remove();
      benchStatus.textContent = `Morpheus on · ${++n} stopped`;
      if (n < total) shieldTimer = setTimeout(step, reduced() ? 0 : 140 + Math.random() * 260);
      else benchStatus.textContent = `Stream ready · ${n} stopped`;
    };
    step();
  };
  const shieldClick = e => { if (e.target.closest('[data-replay]')) runShield(); };

  const BENCH = {
    discover: { render: discover, click: benchClick },
    episodes: { render: episodes, click: episodesClick },
    shield: { render: shieldView, click: shieldClick }
  };
  let benchName = 'discover';
  const setBench = (name, { focus = false } = {}) => {
    const tab = $(`[data-bench="${name}"]`, benchTabs);
    if (!tab) return;
    clearTimeout(shieldTimer);
    benchName = name;
    $$('.bench-tab', benchTabs).forEach(t => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    if (focus) tab.focus();
    placePill(benchTabs, tab);
    benchBody.setAttribute('aria-label', tab.textContent);
    BENCH[name].render();
    if (!reduced()) benchBody.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: spring() });
  };
  if (benchBody && benchTabs) {
    benchTabs.addEventListener('click', e => {
      const t = e.target.closest('[data-bench]');
      if (t) setBench(t.dataset.bench);
    });
    benchTabs.addEventListener('keydown', e => {
      const tabs = $$('.bench-tab', benchTabs);
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      const next = e.key === 'ArrowRight' ? tabs[(i + 1) % tabs.length] : e.key === 'ArrowLeft' ? tabs[(i - 1 + tabs.length) % tabs.length] : null;
      if (next) { e.preventDefault(); setBench(next.dataset.bench, { focus: true }); }
    });
    benchBody.addEventListener('click', e => BENCH[benchName].click(e));
    benchBody.addEventListener('change', e => {
      if (e.target.id !== 'benchShield') return;
      shield = e.target.checked;
      $('#benchEps')?.classList.toggle('is-shielded', shield);
    });
    setBench('discover');
    requestAnimationFrame(() => placePill(benchTabs, $('.bench-tab[aria-selected="true"]', benchTabs), { instant: true }));
  }

  /* Privacy terminal: lines type in the first time it's seen. ------------ */
  const termList = $('.term-lines');
  if (termList && !reduced()) {
    const lines = $$('li', termList).map(li => {
      const val = $('.term-val', li);
      return { li, val, text: val.textContent };
    });
    termList.classList.add('is-typing');
    lines.forEach(l => l.li.classList.add('is-waiting'));
    onceSeen([termList], () => {
      const cursor = document.createElement('span');
      cursor.className = 'term-cursor';
      cursor.setAttribute('aria-hidden', 'true');
      let i = 0;
      const typeLine = () => {
        const l = lines[i];
        if (!l) { termList.classList.remove('is-typing'); return; }
        l.li.classList.remove('is-waiting');
        l.val.textContent = '';
        l.val.after(cursor);
        let c = 0;
        const step = () => {
          c = Math.min(l.text.length, c + 3);
          l.val.textContent = l.text.slice(0, c);
          if (c < l.text.length) setTimeout(step, 16);
          else { i++; setTimeout(typeLine, 160); }
        };
        step();
      };
      setTimeout(typeLine, 250);
    }, '0px 0px -20% 0px');
  }

  /* Chapter lines type themselves in on the red path. -------------------- */
  // The full line stays in place (transparent while typing) so nothing shifts
  // and screen readers get the whole sentence; the typed copy sits on top.
  const typeLine = el => {
    const text = el.textContent.trim();
    el.textContent = '';
    const ghost = document.createElement('span');
    ghost.className = 'tx-ghost';
    ghost.textContent = text;
    const typed = document.createElement('span');
    typed.className = 'tx';
    typed.setAttribute('aria-hidden', 'true');
    el.append(ghost, typed);
    el.classList.add('is-typing');
    let c = 0;
    const step = () => {
      c = Math.min(text.length, c + 2);
      typed.textContent = text.slice(0, c);
      if (c < text.length) setTimeout(step, 22);
      else setTimeout(() => { el.classList.remove('is-typing'); typed.remove(); }, 900);
    };
    step();
  };
  const transmissions = $$('.transmission');
  whenIn(() => {
    if (reduced() || mode() !== 'red') return;
    transmissions.forEach(el => el.classList.add('is-waiting'));
    onceSeen(transmissions, el => { el.classList.remove('is-waiting'); typeLine(el); }, '0px 0px -15% 0px');
  });

  /* The hero window rains in: glyph columns fall and leave the picture. -- */
  const materialize = screen => {
    if (!screen || reduced()) return;
    const w = screen.clientWidth;
    const h = screen.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const c = document.createElement('canvas');
    c.className = 'materialize';
    c.setAttribute('aria-hidden', 'true');
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    screen.append(c);
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#050706';
    ctx.fillRect(0, 0, w, h);
    ctx.font = '14px "Geist Mono", ui-monospace, monospace';
    ctx.textBaseline = 'top';
    const cell = 16;
    const cols = Math.ceil(w / cell);
    const heads = Array.from({ length: cols }, () => -Math.random() * h * 0.4);
    const speed = Array.from({ length: cols }, () => h / (650 + Math.random() * 650));
    let last = performance.now();
    const step = now => {
      const dt = Math.min(48, now - last);
      last = now;
      let done = true;
      for (let i = 0; i < cols; i++) {
        heads[i] += speed[i] * dt;
        const y = heads[i];
        const x = i * cell;
        if (y < h + cell * 4) done = false;
        if (y <= 0) continue;
        const band = cell * 4;
        ctx.clearRect(x, 0, cell, Math.max(0, y - band));
        if (y - band < h) {
          ctx.fillStyle = '#050706';
          ctx.fillRect(x, Math.max(0, y - band), cell, band);
          for (let k = 0; k < 4; k++) {
            const gy = y - cell * (k + 1);
            if (gy < -cell || gy > h) continue;
            ctx.fillStyle = k === 0 ? 'rgba(214, 255, 232, 0.95)' : `rgba(46, 232, 124, ${0.75 - k * 0.2})`;
            ctx.fillText(glyph(), x + 2, gy);
          }
        }
      }
      if (done) c.remove();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  /* Prologue: a short boot, then a choice of two ways in. ---------------- */
  const intro = $('#intro');
  const introSkip = $('#introSkip');
  const outside = ['.skip', '.dock-wrap', 'main', '.foot', '#hud'].map(s => $(s)).filter(Boolean);
  const setInert = on => outside.forEach(el => el.toggleAttribute('inert', on));
  let bootRaf = 0;
  let bootTimers = [];
  let taking = false;
  let cut = null;

  // Layout position, not the drawn one: entrances are paused mid-rise under
  // the prologue, and their transforms would throw the landing off.
  const jumpTo = sel => {
    const el = $(sel);
    if (!el) return;
    let y = 0;
    for (let n = el; n; n = n.offsetParent) y += n.offsetTop;
    const pad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
    scrollTo({ top: y - pad, behavior: 'instant' });
  };

  const enterPage = (m, { cinematic = false } = {}) => {
    root.classList.remove('prologue', 'prologue-out');
    intro?.classList.remove('is-booting', 'is-choice', 'is-taken', 'is-cut', 'is-revealing');
    $$('.pill-choice', intro).forEach(p => p.classList.remove('is-chosen'));
    $$('.capsule', intro).forEach(c => { c.style.visibility = ''; });
    $('.cut', intro)?.remove();
    window.neoCutscene?.dispose();
    rain.pause(false);
    setInert(false);
    if ('scrollRestoration' in history) history.scrollRestoration = 'auto';
    starters.splice(0).forEach(fn => fn());
    onScroll();
    syncDock();
    const target = m === 'blue' ? $('#downloadTitle') : heroTitle;
    if (target) {
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
    if (cinematic) onceSeen([$('#heroWindow .window-screen')].filter(Boolean), materialize, '0px 0px -10% 0px');
    taking = false;
  };

  const showChoice = () => {
    if (!intro || intro.classList.contains('is-choice')) return;
    cancelAnimationFrame(bootRaf);
    bootTimers.forEach(clearTimeout);
    bootTimers = [];
    intro.classList.remove('is-booting');
    intro.classList.add('is-choice');
    if (introSkip) introSkip.textContent = 'Go straight in';
    const title = $('#choiceTitle');
    if (title) { delete title.dataset.decoded; decode(title); }
    $('[data-pill="red"]', intro)?.focus({ preventScroll: true });
  };

  // Land under the cover, then lift it: no long scroll past every section.
  const land = (m, { clean = false } = {}) => {
    if (m === 'blue') jumpTo('#download .download');
    else scrollTo({ top: 0, behavior: 'instant' });
    root.classList.add('prologue-out');
    if (m === 'red' && heroTitle) {
      if (clean) heroTitle.dataset.decoded = '1';
      else decode(heroTitle);
    }
  };

  /* The cutscene (cutscene.js): the capsule breaks open; red goes on into
     the code world, blue straight to the download. Without WebGL it's null. */
  const cutscene = m => window.neoCutscene?.play({
    host: intro,
    mode: m,
    target: heroTitle,
    shots: ['./assets/screen-home.webp', './assets/screen-player.webp', './assets/screen-detail.webp'],
    mark: './assets/logo.svg',
    onStart() {
      intro.classList.add('is-cut');
      if (introSkip) introSkip.textContent = 'Skip';
    },
    onReveal() {
      // After the full scene the title is already decoded on the page's own;
      // a skip lands mid-scene, so it decodes as usual then.
      land(m, { clean: m === 'red' && !cut?.skipped });
      intro.classList.add('is-revealing');
    }
  }) || null;

  const take = (m, { quiet = false } = {}) => {
    if (!intro || taking || !inIntro()) return;
    taking = true;
    try { sessionStorage.setItem('neo-show-mode', m); } catch {}
    root.classList.remove('mode-red', 'mode-blue');
    root.classList.add(`mode-${m}`);
    if (quiet || reduced()) {
      land(m);
      enterPage(m);
      return;
    }
    const pill = $(`[data-pill="${m}"]`, intro);
    intro.classList.add('is-taken');
    pill?.classList.add('is-chosen');
    if (pill) {
      const r = pill.getBoundingClientRect();
      rain.pulse(r.left + r.width / 2);
    }
    cut = cutscene(m);
    if (!cut) {
      land(m);
      enterPage(m, { cinematic: m === 'red' });
      return;
    }
    rain.pause(true);
    cut.done.then(() => {
      cut = null;
      enterPage(m, { cinematic: m === 'red' });
    });
  };

  const runBoot = () => {
    setInert(true);
    scrollTo({ top: 0, behavior: 'instant' });
    if (reduced()) { showChoice(); return; }
    window.neoCutscene?.prepare();
    intro.classList.add('is-booting');
    // Focus moves into the dialog without ringing Skip for mouse users.
    intro.setAttribute('tabindex', '-1');
    intro.focus({ preventScroll: true });
    const lines = $$('#bootLines li');
    lines.forEach((li, i) => {
      bootTimers.push(setTimeout(() => li.classList.add('is-on'), 140 + i * 300));
      bootTimers.push(setTimeout(() => li.classList.add('is-ok'), 140 + i * 300 + 210));
    });
    const cellsEl = $('#bootCells');
    const pct = $('#bootPct');
    const count = 28;
    const cells = Array.from({ length: count }, () => cellsEl.appendChild(document.createElement('i')));
    const t0 = performance.now();
    const dur = 1900;
    const tick = now => {
      if (!intro.classList.contains('is-booting')) return;
      const p = clamp((now - t0) / dur, 0, 1);
      // Fills in fits and starts, like a real load, and always lands on time.
      const e = p >= 1 ? 1 : Math.min(1, 1 - Math.pow(1 - p, 2.4) + Math.sin(p * 19) * 0.015);
      const filled = Math.floor(e * count);
      cells.forEach((c, i) => {
        c.className = i < filled ? 'is-full' : i === filled ? 'is-head' : '';
        c.textContent = i === filled ? glyph() : '';
      });
      pct.textContent = `${Math.round(e * 100)}%`;
      rain.rush(0.5);
      if (p < 1) bootRaf = requestAnimationFrame(tick);
      else bootTimers.push(setTimeout(showChoice, 320));
    };
    bootRaf = requestAnimationFrame(tick);
  };

  if (intro) {
    const skipCut = () => {
      if (cut && performance.now() - cut.startedAt > 450) {
        cut.skipped = true;
        cut.skip();
      }
    };
    intro.addEventListener('click', e => {
      if (taking) { skipCut(); return; }
      const pill = e.target.closest('[data-pill]');
      if (pill) { take(pill.dataset.pill); return; }
      if (e.target.closest('#introSkip')) {
        if (intro.classList.contains('is-booting')) showChoice();
        else take('red', { quiet: true });
        return;
      }
      if (intro.classList.contains('is-booting')) showChoice();
    });
    document.addEventListener('keydown', e => {
      if (!inIntro()) return;
      if (taking) {
        if (!e.repeat && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); skipCut(); }
        return;
      }
      if (intro.classList.contains('is-booting')) {
        if (e.key === 'Tab' || e.key === 'Shift') return;
        e.preventDefault();
        showChoice();
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); take('red', { quiet: true }); return; }
      const pills = $$('[data-pill]', intro);
      const i = pills.indexOf(document.activeElement);
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const next = i < 0 ? pills[0] : pills[(i + (e.key === 'ArrowRight' ? 1 : -1) + pills.length) % pills.length];
        next.focus();
      } else if (e.key === 'r' || e.key === 'R') take('red');
      else if (e.key === 'b' || e.key === 'B') take('blue');
    });
    // The pills lean toward the pointer.
    const pillHost = $('#pills');
    pillHost?.addEventListener('pointermove', e => {
      $$('.pill-choice', pillHost).forEach(p => {
        const r = p.getBoundingClientRect();
        p.style.setProperty('--lx', clamp((e.clientX - (r.left + r.width / 2)) / r.width, -1, 1).toFixed(3));
        p.style.setProperty('--ly', clamp((e.clientY - (r.top + r.height / 2)) / r.height, -1, 1).toFixed(3));
      });
    });
    pillHost?.addEventListener('pointerleave', () => $$('.pill-choice', pillHost).forEach(p => { p.style.removeProperty('--lx'); p.style.removeProperty('--ly'); }));
    if (inIntro()) runBoot();
  }

  // Replay: forget the choice and start the prologue again from the top.
  $('#replayIntro')?.addEventListener('click', () => {
    try { sessionStorage.removeItem('neo-show-mode'); } catch {}
    history.replaceState(null, '', location.pathname);
    location.reload();
  });

  /* Copy buttons ---------------------------------------------------------- */
  document.addEventListener('click', async e => {
    const btn = e.target.closest('[data-copy]');
    if (!btn) return;
    const target = $(btn.dataset.copy);
    if (!target) return;
    let ok = false;
    try { await navigator.clipboard.writeText(target.textContent.trim()); ok = true; } catch {}
    const prev = btn.dataset.label || btn.textContent;
    btn.dataset.label = prev;
    btn.textContent = ok ? 'Copied' : 'Select it';
    btn.classList.toggle('is-done', ok);
    if (!ok) getSelection()?.selectAllChildren(target);
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { btn.textContent = prev; btn.classList.remove('is-done'); }, 1600);
  });

  // Fonts change text widths, so pills are placed again once they load.
  document.fonts?.ready.then(() => {
    syncDock();
    placePill(reelTabs, $('[aria-selected="true"]', reelTabs), { instant: true });
    placePill(benchTabs, $('.bench-tab[aria-selected="true"]', benchTabs), { instant: true });
  });
})();
