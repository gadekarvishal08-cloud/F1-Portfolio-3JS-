/* ============================================================
   CINEMATIC PORTFOLIO — main.js
   Frame-sequence canvas player (Apple-style, no video seeking)
   + Lenis smooth scroll + Three.js particle overlay
   ============================================================ */

// ── Custom cursor ─────────────────────────────────────────────
document.addEventListener('mousemove', e => {
  document.documentElement.style.setProperty('--cx', e.clientX + 'px');
  document.documentElement.style.setProperty('--cy', e.clientY + 'px');
});

// ════════════════════════════════════════════════════════════
// LENIS — smooth inertia scroll
// ════════════════════════════════════════════════════════════
const lenis = new Lenis({
  duration:        1.4,
  easing:          t => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
  smoothWheel:     true,
  wheelMultiplier: 0.9,
  touchMultiplier: 1.5,
});

// Single master RAF: drives Lenis + everything downstream
function masterRAF(t) { requestAnimationFrame(masterRAF); lenis.raf(t); }
requestAnimationFrame(masterRAF);


// ════════════════════════════════════════════════════════════
// FRAME-SEQUENCE CANVAS PLAYER
// ════════════════════════════════════════════════════════════
(async function initFramePlayer() {
  const heroSticky = document.getElementById('hero-sticky');
  const heroSect   = document.getElementById('hero');
  const heroText   = document.querySelector('.hero-content');
  const scrollHint = document.querySelector('.scroll-hint');
  const loaderBar  = document.querySelector('.loader-bar');

  // Create canvas — simple CSS pixels, no DPR transform tricks
  const fc  = document.createElement('canvas');
  fc.id     = 'frame-canvas';
  heroSticky.insertBefore(fc, heroSticky.firstChild);
  const ctx = fc.getContext('2d');

  // Size canvas = viewport CSS pixels. No scale transform.
  function sizeCanvas() {
    fc.width  = window.innerWidth;
    fc.height = window.innerHeight;
  }
  sizeCanvas();

  // Load metadata
  let TOTAL = 330, SRC_W = 1280, SRC_H = 720;
  try {
    const m = await fetch('frames/meta.json').then(r => r.json());
    TOTAL = m.total; SRC_W = m.w; SRC_H = m.h;
  } catch (e) { /* use defaults */ }

  // Preload all frames
  const frames = new Array(TOTAL).fill(null);
  let loaded = 0;

  await new Promise(resolve => {
    const BATCH = 16;
    let started = 0, done = 0;
    function next() {
      if (started >= TOTAL) return;
      const i = started++;
      const img = new Image();
      img.onload = () => {
        frames[i] = img;
        done++; loaded++;
        if (loaderBar) loaderBar.style.width = (done / TOTAL * 100) + '%';
        if (done === TOTAL) resolve();
        else next();
      };
      img.onerror = () => { done++; if (done === TOTAL) resolve(); else next(); };
      img.src = `frames/f${String(i).padStart(4,'0')}.jpg`;
    }
    for (let c = 0; c < BATCH && c < TOTAL; c++) next();
  });

  // Cover-fit: scale image to fill canvas, center-crop if needed
  function draw(img) {
    if (!img) return;
    const W = fc.width, H = fc.height;
    // Scale factor so image covers the canvas
    const s  = Math.max(W / SRC_W, H / SRC_H);
    // Scaled image dimensions
    const dw = SRC_W * s, dh = SRC_H * s;
    // Offset to center the scaled image
    const dx = (W - dw) / 2, dy = (H - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  // Draw first frame right away
  if (frames[0]) draw(frames[0]);

  // Resize: re-size canvas and redraw current frame
  let currentFrame = 0;
  window.addEventListener('resize', () => {
    sizeCanvas();
    if (frames[currentFrame]) draw(frames[currentFrame]);
  });

  // Scroll → frame index
  let exactTarget = 0;

  lenis.on('scroll', ({ scroll }) => {
    const heroH   = Math.max(heroSect.offsetHeight - window.innerHeight, 1);
    const progress = Math.min(Math.max(scroll / heroH, 0), 1);
    exactTarget = progress * (TOTAL - 1);

    // Hero text fades out early
    const alpha = Math.max(0, 1 - progress * 6.5);
    heroText.style.opacity   = alpha;
    heroText.style.transform = `translateY(${progress * -50}px)`;
    scrollHint.style.opacity = scroll > 30 ? '0' : '1';

    // Canvas fades to black over the last 15% of hero scroll — seamless cut
    // into the About section which also has a black background.
    fc.style.opacity = progress > 0.85
      ? Math.max(0, 1 - (progress - 0.85) / 0.15).toFixed(3)
      : '1';
  });

  // RAF draw loop — blends adjacent frames for sub-frame smoothness
  let drawnFrame = -1;
  (function loop() {
    requestAnimationFrame(loop);
    const a = Math.floor(exactTarget);
    const b = Math.min(a + 1, TOTAL - 1);
    const t = exactTarget - a;

    // Only redraw if frame changed
    if (a === drawnFrame && t < 0.01) return;
    drawnFrame = a;

    if (frames[a]) {
      draw(frames[a]);
      // Blend next frame on top for smooth transition
      if (t > 0.01 && frames[b]) {
        ctx.save();
        ctx.globalAlpha = t;
        draw(frames[b]);
        ctx.restore();
      }
    }
    currentFrame = a;
  })();
})();




// ════════════════════════════════════════════════════════════
// LOADER — fires after frames are preloaded (above async handles bar)
// ════════════════════════════════════════════════════════════
window.addEventListener('load', () => {
  // Delay slightly so frame player finishes first
  const checkReady = setInterval(() => {
    const bar = document.querySelector('.loader-bar');
    if (!bar) return;
    const pct = parseFloat(bar.style.width || '0');
    if (pct >= 100) {
      clearInterval(checkReady);
      setTimeout(revealHero, 200);
    }
  }, 100);
  // Fallback: show after 4s regardless
  setTimeout(revealHero, 4000);
});

let revealed = false;
function revealHero() {
  if (revealed) return;
  revealed = true;
  const loader = document.getElementById('loader');
  loader.classList.add('hidden');
  document.querySelector('.hero-eyebrow').classList.add('visible');
  document.querySelectorAll('.name-line').forEach(el => el.classList.add('visible'));
  document.querySelector('.hero-tagline').classList.add('visible');
  document.querySelector('.hero-btn').classList.add('visible');
  document.querySelector('.scroll-hint').classList.add('visible');
  document.querySelector('.nav-brand').classList.add('visible');
  document.querySelector('.nav-links').classList.add('visible');
}


// ════════════════════════════════════════════════════════════
// NAV
// ════════════════════════════════════════════════════════════
const nav = document.getElementById('nav');
lenis.on('scroll', ({ scroll }) => nav.classList.toggle('scrolled', scroll > 60));


// ════════════════════════════════════════════════════════════
// MOBILE MENU
// ════════════════════════════════════════════════════════════
const toggle    = document.querySelector('.nav-toggle');
const mobileMenu = document.getElementById('mobile-menu');
let menuOpen = false;

toggle.addEventListener('click', () => {
  menuOpen = !menuOpen;
  mobileMenu.classList.toggle('open', menuOpen);
  document.body.style.overflow = menuOpen ? 'hidden' : '';
  const spans = toggle.querySelectorAll('span');
  spans[0].style.transform = menuOpen ? 'translateY(7px) rotate(45deg)'  : '';
  spans[1].style.transform = menuOpen ? 'translateY(0)  rotate(-45deg)' : '';
});
mobileMenu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
  menuOpen = false;
  mobileMenu.classList.remove('open');
  document.body.style.overflow = '';
  toggle.querySelectorAll('span').forEach(s => s.style.transform = '');
}));


// ════════════════════════════════════════════════════════════
// SCROLL REVEAL + SKILL BARS
// Driven by Lenis scroll event so reveals are perfectly in sync
// with smooth-scroll position (IntersectionObserver misses frames
// when Lenis interpolates window.scrollY between RAF ticks).
// ════════════════════════════════════════════════════════════
const revealEls = [...document.querySelectorAll('.reveal-up')];
const skillEls  = [...document.querySelectorAll('.skill')];

function checkScrollReveals() {
  const vh      = window.innerHeight;
  const trigger = vh * 0.88; // fire when element top is within top 88% of viewport

  revealEls.forEach(el => {
    if (el.classList.contains('visible')) return;
    if (el.getBoundingClientRect().top < trigger) {
      const pending = [...el.parentElement.querySelectorAll('.reveal-up:not(.visible)')];
      el.style.transitionDelay = Math.max(0, pending.indexOf(el)) * 80 + 'ms';
      el.classList.add('visible');
    }
  });

  skillEls.forEach(el => {
    if (el.dataset.triggered) return;
    if (el.getBoundingClientRect().top < vh * 0.85) {
      el.dataset.triggered = '1';
      const fill = el.querySelector('.skill-fill');
      if (fill) setTimeout(() => { fill.style.width = (el.dataset.pct || 0) + '%'; }, 200);
    }
  });
}

lenis.on('scroll', checkScrollReveals);
// Run once after the hero finishes loading so above-fold items reveal immediately
window.addEventListener('load', () => setTimeout(checkScrollReveals, 500));
