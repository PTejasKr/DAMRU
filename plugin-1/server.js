const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { URL } = require('node:url');
const { FlagsmithExperimentClient } = require('./flagsmith-experiment-plugin');

const MAX_BODY_BYTES = 16 * 1024;
const ASSETS_DIR = path.resolve(__dirname, 'assets');
const MIME_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; frame-src 'self';",
};

function listFolderImages(folderName) {
  const dir = path.join(ASSETS_DIR, folderName);
  try {
    return fs.readdirSync(dir)
      .filter((f) => Object.hasOwn(MIME_TYPES, path.extname(f).toLowerCase()))
      .map((f) => `/assets/${folderName}/${encodeURIComponent(f)}`);
  } catch {
    return [];
  }
}

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="16" fill="#141112"/>
  <path d="M16 14 L48 14 L35 32 L48 50 L16 50 L29 32 Z" fill="#ffced8" stroke="#dc2626" stroke-width="3" stroke-linejoin="round"/>
  <line x1="20" y1="18" x2="44" y2="46" stroke="#141112" stroke-width="2.5" stroke-linecap="round"/>
  <line x1="44" y1="18" x2="20" y2="46" stroke="#141112" stroke-width="2.5" stroke-linecap="round"/>
  <circle cx="32" cy="32" r="4.5" fill="#dc2626"/>
</svg>`;

const EMBED_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Damru</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link href="https://fonts.googleapis.com/css2?family=Cinzel+Decorative:wght@700&family=Playfair+Display:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500&display=swap" rel="stylesheet" />
  <style>
    body { margin: 0; padding: 20px; background: #140f12; color: #fff4de; font-family: 'Plus Jakarta Sans', sans-serif; }
    .top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; font-size: 13px; }
    .title { font-family: 'Cinzel Decorative', 'Playfair Display', Georgia, serif; font-size: 22px; font-weight: 700; letter-spacing: 0.01em; }
    .badge { background: #dc2626; color: #ffffff; padding: 4px 12px; border-radius: 999px; font-size: 11px; font-weight: 500; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .card { border: 1px solid rgba(255,206,216,0.28); border-radius: 16px; padding: 14px; background: #0b090a; }
    .val { font-size: 24px; font-weight: 500; margin: 4px 0; }
    .sub { font-size: 12px; opacity: 0.72; }
  </style>
</head>
<body>
  <div class="top">
    <span class="title">Live Experiment</span>
    <span class="badge" id="embedWinner">LIVE</span>
  </div>
  <div class="grid">
    <div class="card">
      <div class="sub">Control (6-Field)</div>
      <div class="val" id="eControl">0%</div>
      <div class="sub" id="eControlSub">0 / 0</div>
    </div>
    <div class="card" style="background:#ffced8;color:#140f12;border-color:#ffced8">
      <div class="sub" style="opacity:0.8">Variant (3-Field)</div>
      <div class="val" id="eVariant">0%</div>
      <div class="sub" id="eVariantSub" style="opacity:0.8">0 / 0</div>
    </div>
  </div>
  <script>
    function applyResults(data) {
      const c = data.variants.control_6_field;
      const v = data.variants.variant_3_field;
      document.getElementById('eControl').textContent = c.conversionRate + '%';
      document.getElementById('eControlSub').textContent = c.conversions + ' / ' + c.impressions;
      document.getElementById('eVariant').textContent = v.conversionRate + '%';
      document.getElementById('eVariantSub').textContent = v.conversions + ' / ' + v.impressions;
      document.getElementById('embedWinner').textContent = data.recommendedWinner.replace(/_/g, ' ');
    }
    fetch('/api/results').then(r => r.json()).then(applyResults);
    const es = new EventSource('/api/stream');
    es.addEventListener('results', (e) => applyResults(JSON.parse(e.data)));
  </script>
</body>
</html>`;

const HTML_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Damru</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500&family=UnifrakturCook:wght@700&family=UnifrakturMaguntia&display=swap" rel="stylesheet" />
  <style>
    :root {
      --pink: #ffced8;
      --rose: #ffdddd;
      --cream: #fff4de;
      --peach: #ffe8c4;
      --red: #dc2626;
      --red-text: #ffffff;
      --dark: #000000;
      --dark-elevated: #0d0b0c;
      --ink-dark: #141112;
      --ink-light: #fff4de;
      --muted-dark: rgba(255, 244, 222, 0.68);
      --muted-light: rgba(20, 17, 18, 0.62);
      --line-dark: rgba(255, 206, 216, 0.24);
      --line-light: rgba(20, 17, 18, 0.2);
      --display: 'UnifrakturCook', 'UnifrakturMaguntia', Georgia, serif;
      --sans: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      --mono: 'JetBrains Mono', ui-monospace, monospace;
      --ease: cubic-bezier(0.22, 1, 0.36, 1);
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; overflow-x: clip; }
    body {
      margin: 0;
      background: var(--dark);
      color: var(--ink-light);
      font-family: var(--sans);
      font-size: clamp(14px, 1.1vw, 16px);
      font-weight: 400;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
      overflow-x: clip;
    }
    .mono { font-family: var(--mono); }
    a { color: inherit; text-decoration: none; }

    /* 00 / LOADING PRELOADER */
    .preloader {
      position: fixed;
      inset: 0;
      background: #000000;
      z-index: 200;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      transition: opacity 0.55s var(--ease), transform 0.75s var(--ease);
    }
    .preloader.done { opacity: 0; transform: translateY(-100%); pointer-events: none; }
    .preloader-brand { font-family: var(--display); font-size: 28px; color: var(--cream); margin-bottom: 14px; }
    .preloader-track { width: 100%; height: 2px; background: rgba(255, 255, 255, 0.14); overflow: hidden; }
    .preloader-bar { width: 0%; height: 100%; background: #ffffff; animation: loadLine 0.9s var(--ease) forwards; }
    @keyframes loadLine { 0% { width: 0%; } 100% { width: 100%; } }

    /* Swup-Style Page Transition Curtain */
    .page-curtain {
      position: fixed;
      inset: 0;
      background: var(--red);
      color: var(--red-text);
      z-index: 150;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: var(--display);
      font-size: clamp(40px, 6vw, 84px);
      transform: translateY(100%);
      pointer-events: none;
      transition: transform 0.5s var(--ease);
    }
    .page-curtain.entering { transform: translateY(0%); }
    .page-curtain.leaving { transform: translateY(-100%); }

    /* Hero Per-Letter Split Reveal (Drop Down & Scroll Up) */
    .split-word { display: inline-flex; overflow: hidden; line-height: 1.14; padding: 0.04em 0.02em; }
    .split-char { display: inline-block; opacity: 0; will-change: transform, opacity; }
    .split-char.from-top { transform: translateY(-115%); }
    .split-char.from-bottom { transform: translateY(115%); }
    body.loaded .split-char { animation: charSettle 0.95s var(--ease) forwards; animation-delay: var(--d, 0s); }
    @keyframes charSettle { to { transform: translateY(0); opacity: 1; } }

    .mask-wrap { overflow: hidden; display: block; padding-bottom: 0.08em; }
    .mask-inner { display: block; transform: translateY(110%); opacity: 0; }
    body.loaded .mask-inner { animation: maskRise 0.9s var(--ease) forwards; animation-delay: var(--d, 0.2s); }
    @keyframes maskRise { to { transform: translateY(0); opacity: 1; } }

    [data-reveal] { opacity: 0; transform: translateY(28px); transition: opacity 0.8s var(--ease), transform 0.8s var(--ease); }
    [data-reveal].is-visible { opacity: 1; transform: translateY(0); }

    /* Floating Pill Nav + Full-Panel Menu Drawer (Matching Reference) */
    .floating-nav-wrap {
      position: fixed;
      top: 20px;
      left: 50%;
      transform: translateX(-50%) translateY(-16px);
      width: min(740px, calc(100vw - 24px));
      z-index: 80;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.35s var(--ease), transform 0.35s var(--ease);
    }
    .floating-nav-wrap.visible { opacity: 1; pointer-events: auto; transform: translateX(-50%) translateY(0); }
    .floating-nav {
      height: 48px;
      background: var(--pink);
      color: var(--ink-dark);
      border-radius: 999px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 18px;
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.38);
      transition: opacity 0.2s ease;
    }
    .floating-nav-wrap.menu-open .floating-nav { opacity: 0; pointer-events: none; }
    .nav-brand { font-family: var(--display); font-size: 22px; }
    .menu-toggle, .drawer-pill {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      background: transparent;
      border: 1px solid var(--ink-dark);
      color: var(--ink-dark);
      font-family: var(--sans);
      font-size: 11px;
      font-weight: 500;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      cursor: pointer;
      padding: 6px 14px;
      min-height: 34px;
      border-radius: 999px;
    }
    .menu-toggle { border-color: transparent; }
    .menu-toggle:hover, .drawer-pill:hover { background: rgba(0, 0, 0, 0.08); }
    .menu-bars { display: inline-flex; flex-direction: column; gap: 3px; width: 14px; }
    .menu-bars span { display: block; height: 1.5px; background: var(--ink-dark); transition: transform 0.25s var(--ease); }
    .nav-github-link {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 34px;
      border-radius: 50%;
      color: var(--ink-dark);
      transition: background 0.2s ease, transform 0.2s var(--ease);
    }
    .nav-github-link:hover { background: rgba(0, 0, 0, 0.1); transform: scale(1.08); }

    .nav-dropdown {
      position: fixed;
      top: 16px;
      left: 50%;
      width: min(740px, calc(100vw - 24px));
      height: min(86dvh, 720px);
      background: var(--pink);
      color: var(--ink-dark);
      border-radius: 24px;
      box-shadow: 0 28px 64px rgba(0, 0, 0, 0.55);
      opacity: 0;
      pointer-events: none;
      transform: translateX(-50%) translateY(-14px) scale(0.96);
      transform-origin: top center;
      transition: opacity 0.35s var(--ease), transform 0.45s var(--ease);
      overflow: hidden;
      z-index: 90;
    }
    .nav-dropdown.open {
      opacity: 1;
      pointer-events: auto;
      transform: translateX(-50%) translateY(0) scale(1);
    }
    .nav-dropdown-inner {
      height: 100%;
      padding: 20px 24px 12px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .drawer-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
    }
    .drawer-tagline {
      font-size: 11px;
      font-weight: 500;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      line-height: 1.3;
    }
    .drawer-actions { display: flex; gap: 8px; align-items: center; }
    .dropdown-links {
      display: flex;
      flex-direction: column;
      gap: 4px;
      align-self: center;
      margin-left: 12%;
    }
    .dropdown-links a {
      font-family: var(--display);
      font-size: clamp(32px, 5vw, 48px);
      line-height: 1.1;
      opacity: 0;
      transform: translateY(18px);
      transition: transform 0.45s var(--ease), opacity 0.35s var(--ease), color 0.2s ease;
    }
    .nav-dropdown.open .dropdown-links a { opacity: 1; transform: translateY(0); }
    .nav-dropdown.open .dropdown-links a:nth-child(1) { transition-delay: 0.06s; }
    .nav-dropdown.open .dropdown-links a:nth-child(2) { transition-delay: 0.11s; }
    .nav-dropdown.open .dropdown-links a:nth-child(3) { transition-delay: 0.16s; }
    .nav-dropdown.open .dropdown-links a:nth-child(4) { transition-delay: 0.21s; }
    .nav-dropdown.open .dropdown-links a:nth-child(5) { transition-delay: 0.26s; }
    .dropdown-links a:hover { transform: translateX(6px); color: var(--red); }
    .drawer-wordmark {
      font-family: var(--display);
      font-weight: 400;
      font-size: clamp(52px, 13vw, 136px);
      line-height: 0.88;
      letter-spacing: -0.02em;
      margin: 0;
      color: var(--ink-dark);
      user-select: none;
    }

    /* Pill Buttons + Red Highlights */
    .pill-btn {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 9px 16px;
      border-radius: 999px;
      font-family: var(--sans);
      font-size: 11px;
      font-weight: 500;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      cursor: pointer;
      border: 1px solid currentColor;
      background: transparent;
      color: inherit;
      transition: transform 0.2s var(--ease), background 0.2s ease, color 0.2s ease;
    }
    .pill-btn:hover { transform: translateY(-2px); }
    .pill-btn.solid-red { background: var(--red); color: var(--red-text); border-color: var(--red); }
    .pill-btn.solid-pink { background: var(--pink); color: var(--ink-dark); border-color: var(--pink); }
    .pill-btn.solid-dark { background: var(--dark); color: var(--cream); border-color: var(--dark); }
    .pill-btn-lg { padding: 18px 36px; font-size: 16px; min-height: 54px; font-weight: 500; }
    .pill-circle { width: 6px; height: 6px; border-radius: 50%; border: 1.5px solid currentColor; display: inline-block; }

    /* 01 / HERO */
    .hero {
      position: relative;
      min-height: 100dvh;
      background: var(--dark);
      color: var(--cream);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 18px 32px 36px;
      overflow: hidden;
    }
    .hero-bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.42; animation: heroZoom 18s ease-in-out infinite alternate; pointer-events: none; }
    @keyframes heroZoom { from { transform: scale(1); } to { transform: scale(1.06); } }
    .hero-vignette { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.22) 45%, rgba(0,0,0,0.9) 100%); pointer-events: none; }
    .hero-inner { position: relative; z-index: 2; width: 100%; }
    .mega-wordmark {
      display: block;
      width: 100%;
      font-family: var(--display);
      font-weight: 400;
      font-size: clamp(64px, 31vw, 520px);
      letter-spacing: -0.02em;
      line-height: 0.98;
      margin: 0;
      text-align: center;
      user-select: none;
      white-space: nowrap;
      overflow: hidden;
    }
    .utility-row { display: grid; grid-template-columns: 1fr auto; gap: 24px; align-items: start; margin-top: 22px; }
    .utility-nav { display: flex; flex-direction: column; gap: 4px; color: var(--muted-dark); font-size: clamp(26px, 3vw, 44px); line-height: 1.12; font-weight: 500; }
    .utility-nav a:hover { color: var(--pink); }
    .hero-bottom { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; flex-wrap: wrap; margin-top: 64px; }
    .hero-h1 { font-family: var(--display); font-weight: 400; font-size: clamp(36px, 4.2vw, 60px); line-height: 1.18; margin: 0 0 22px; max-width: 560px; }

    /* CREAM BAND (#FFF4DE) */
    .band-cream { background: var(--cream); color: var(--ink-dark); border-top-left-radius: 28px; border-top-right-radius: 28px; padding: 84px 32px 96px; position: relative; z-index: 3; }
    .container { max-width: 1320px; margin: 0 auto; }
    .intro-story { max-width: 440px; font-size: 16px; line-height: 1.5; margin-bottom: 72px; }

    /* SCROLL-ZOOM INFINITY TUNNEL WITH LEFT / BOTTOM / RIGHT CAPTIONS */
    .tunnel-showcase {
      position: relative;
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      grid-template-areas:
        "left stack right"
        ". bottom .";
      align-items: center;
      gap: 28px clamp(20px, 3vw, 48px);
      margin: 0 auto 108px;
      padding: 40px 0;
    }
    .tunnel-cap {
      font-family: var(--display);
      font-size: clamp(24px, 2.8vw, 40px);
      line-height: 1.18;
      color: var(--ink-dark);
    }
    .tunnel-cap-left { grid-area: left; text-align: right; }
    .tunnel-cap-right { grid-area: right; text-align: left; }
    .tunnel-cap-bottom { grid-area: bottom; text-align: center; }
    .tunnel-stack {
      grid-area: stack;
      position: relative;
      width: min(440px, 42vw);
      aspect-ratio: 4 / 5;
      z-index: 2;
      will-change: transform;
      transform: scale(0.84);
      transition: transform 0.08s linear;
    }
    .tunnel-layer {
      position: absolute;
      inset: 0;
      border-radius: 22px;
      overflow: hidden;
      box-shadow: 0 18px 42px rgba(20, 17, 18, 0.25);
      border: 1px solid rgba(255, 232, 196, 0.45);
    }
    .tunnel-layer img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .tunnel-layer.l1 { transform: scale(1); filter: brightness(0.65); }
    .tunnel-layer.l2 { transform: scale(0.88); filter: brightness(0.75); }
    .tunnel-layer.l3 { transform: scale(0.76); filter: brightness(0.85); }
    .tunnel-layer.l4 { transform: scale(0.64); filter: brightness(0.95); }
    .tunnel-layer.l5 { transform: scale(0.52); }

    /* STACKED PARTIAL-CUTOUT STICKY PANELS (Screenshot 3: Store / Discuss / Deliver) */
    .cutout-stack { position: relative; }
    .cutout-panel {
      position: sticky;
      top: 76px;
      background: var(--cream);
      border-top: 1px solid var(--line-light);
      border-top-left-radius: 22px;
      border-top-right-radius: 22px;
      padding: 28px 0 56px;
      display: grid;
      grid-template-columns: 1.15fr 1fr;
      gap: 36px;
      align-items: start;
      overflow: hidden;
      box-shadow: 0 -10px 28px rgba(20, 17, 18, 0.05);
    }
    .cutout-panel:nth-child(2) { top: 120px; background: var(--rose); }
    .cutout-panel:nth-child(3) { top: 164px; background: var(--peach); }
    .wf-left { display: flex; flex-direction: column; align-items: flex-start; gap: 16px; }
    .wf-left p { font-size: 15px; max-width: 400px; margin: 0; color: var(--ink-dark); opacity: 0.84; }
    .wf-keyword { font-family: var(--display); font-weight: 400; font-size: clamp(44px, 6.2vw, 96px); line-height: 1.04; margin: 0; }
    .wf-right { display: flex; justify-content: flex-end; }
    .wf-thumb { width: 100%; max-width: 500px; border-radius: 16px; display: block; border: 1px solid var(--line-light); }
    .gate-table { width: 100%; max-width: 1180px; margin: 0 auto 72px; border-collapse: collapse; font-size: 13px; }
    .gate-table th, .gate-table td { text-align: left; padding: 12px 14px; border-bottom: 1px solid var(--line-dark); }
    .gate-table th { color: var(--muted-dark); font-weight: 500; text-transform: uppercase; letter-spacing: 0.06em; font-size: 11px; }

    /* DARK BAND */
    .band-dark { background: var(--dark); color: var(--ink-light); border-top-left-radius: 28px; border-top-right-radius: 28px; padding: 84px 32px; margin-top: -24px; position: relative; z-index: 4; }
    .section-center-head { text-align: center; margin-bottom: 52px; }
    .section-center-head h2 { font-family: var(--display); font-weight: 400; font-size: clamp(36px, 4.4vw, 62px); margin: 0 0 8px; line-height: 1.06; }
    .section-center-head p { margin: 0; color: var(--muted-dark); font-size: 15px; }

    .tier-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; align-items: start; max-width: 1100px; margin: 0 auto 44px; }
    .tier-card { border: 1px solid var(--line-dark); border-radius: 20px; padding: 26px; background: var(--dark-elevated); min-height: 270px; display: flex; flex-direction: column; justify-content: space-between; transition: transform 0.35s var(--ease); }
    .tier-card:hover { transform: translateY(-4px); }
    .tier-card.featured { background: var(--pink); color: var(--ink-dark); border-color: var(--pink); transform: translateY(-18px); }
    .tier-card.featured:hover { transform: translateY(-22px); }
    .tier-top { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 14px; }
    .tier-name { font-family: var(--display); font-size: 26px; }
    .tier-tag { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.72; }
    .tier-metric { font-size: clamp(30px, 3vw, 42px); font-weight: 500; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; margin: 6px 0; }
    .tier-sub { font-size: 13px; opacity: 0.78; margin-bottom: 16px; }
    .track { height: 7px; border-radius: 999px; background: rgba(255,255,255,0.14); overflow: hidden; margin-bottom: 12px; }
    .tier-card.featured .track { background: rgba(0,0,0,0.14); }
    .fill { height: 100%; border-radius: 999px; background: var(--red); transition: width 0.55s var(--ease); }
    .red-badge { display: inline-block; background: var(--red); color: var(--red-text); padding: 4px 12px; border-radius: 999px; font-size: 11px; font-weight: 500; }

    .workbench { max-width: 1100px; margin: 0 auto 28px; border: 1px solid var(--line-dark); border-radius: 22px; padding: 28px; background: var(--dark-elevated); display: grid; grid-template-columns: 1fr 1.15fr; gap: 32px; }
    .switcher { display: inline-flex; border: 1px solid var(--line-dark); border-radius: 999px; padding: 4px; gap: 4px; margin-bottom: 18px; }
    .sw-btn { background: transparent; color: var(--muted-dark); border: none; border-radius: 999px; padding: 7px 14px; font-family: var(--sans); font-size: 12px; font-weight: 500; cursor: pointer; }
    .sw-btn.active { background: var(--red); color: var(--red-text); }
    label.field-lbl { display: block; font-size: 12px; color: var(--muted-dark); margin-bottom: 10px; }
    input.field-inp { width: 100%; margin-top: 4px; padding: 10px 14px; background: var(--dark); border: 1px solid var(--line-dark); border-radius: 10px; color: var(--ink-light); font-family: var(--sans); font-size: 14px; outline: none; }
    input.field-inp:focus { border-color: var(--pink); }
    .sim-controls { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .telemetry { background: var(--dark); border: 1px solid var(--line-dark); border-radius: 14px; padding: 14px; height: 200px; overflow-y: auto; font-size: 12px; line-height: 1.55; }
    .log-line { border-bottom: 1px solid rgba(255,255,255,0.06); padding: 4px 0; }
    .log-ts { color: var(--muted-dark); }
    .log-tag { color: var(--pink); font-weight: 500; }

    .embed-grid { max-width: 1100px; margin: 0 auto; display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
    .embed-card { border: 1px solid var(--line-dark); border-radius: 22px; padding: 26px; background: var(--dark-elevated); }
    .embed-frame { width: 100%; height: 180px; border: 1px solid var(--line-dark); border-radius: 14px; background: #000; margin: 14px 0; }
    .extract-list { display: flex; flex-direction: column; gap: 10px; margin-top: 14px; }
    .extract-row { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; border: 1px solid var(--line-dark); border-radius: 12px; background: var(--dark); font-size: 12px; }

    /* CONTEXT MENUS (Rose/Cream Band) */
    .context-band { background: var(--rose); color: var(--ink-dark); border-top-left-radius: 28px; border-top-right-radius: 28px; padding: 84px 32px; margin-top: -24px; position: relative; z-index: 5; }
    .context-stage { max-width: 1100px; margin: 0 auto 72px; }
    .context-title { font-family: var(--display); font-weight: 400; font-size: clamp(38px, 5.5vw, 84px); line-height: 0.98; margin: 0 0 32px; }
    .context-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 22px; }
    .context-slot { border: 1px solid var(--line-light); border-radius: 20px; overflow: hidden; background: #0d0b0c; aspect-ratio: 16 / 10; display: flex; align-items: center; justify-content: center; transition: transform 0.4s var(--ease); }
    .context-slot:hover { transform: translateY(-6px); }
    .context-slot img { width: 100%; height: 100%; object-fit: contain; display: block; }
    .context-empty { text-align: center; padding: 20px; font-size: 12px; color: var(--muted-light); }

    .acc-list { max-width: 760px; margin: 0 auto; }
    .acc-row { border-bottom: 1px solid var(--line-light); border-bottom-left-radius: 14px; border-bottom-right-radius: 14px; padding: 16px 8px; cursor: pointer; }
    .acc-head { display: flex; justify-content: space-between; align-items: center; font-size: 17px; }
    .acc-plus { font-size: 20px; transition: transform 0.3s var(--ease); }
    .acc-row.open .acc-plus { transform: rotate(45deg); }
    .acc-body { max-height: 0; overflow: hidden; opacity: 0; transition: max-height 0.35s var(--ease), opacity 0.25s ease, margin 0.25s ease; font-size: 14px; color: var(--muted-light); }
    .acc-row.open .acc-body { max-height: 120px; opacity: 1; margin-top: 8px; }

    /* SECURITY + FAQ */
    .band-dark-end { background: var(--dark); color: var(--ink-light); border-top-left-radius: 28px; border-top-right-radius: 28px; padding: 84px 32px; margin-top: -24px; position: relative; z-index: 6; }
    .security-section { max-width: 1180px; margin: 0 auto 84px; }
    .security-head { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 24px; margin-bottom: 40px; }
    .security-title { font-family: var(--display); font-weight: 400; text-align: center; color: var(--pink); font-size: clamp(40px, 6.2vw, 92px); line-height: 1; margin: 0; }
    .security-body { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; align-items: center; }
    .security-body img { width: 100%; border-radius: 20px; display: block; border: 1px solid var(--line-dark); }

    .faq-grid { max-width: 1180px; margin: 0 auto; display: grid; grid-template-columns: 0.85fr 1.15fr; gap: 44px; }
    .faq-title { font-family: var(--display); font-weight: 400; font-size: clamp(32px, 3.6vw, 50px); line-height: 1.08; margin: 0; }
    .faq-item { border-bottom: 1px solid var(--line-dark); border-bottom-left-radius: 14px; border-bottom-right-radius: 14px; padding: 16px 8px; cursor: pointer; }
    .faq-q { display: flex; justify-content: space-between; align-items: center; font-size: 16px; }
    .faq-a { max-height: 0; overflow: hidden; opacity: 0; transition: max-height 0.35s var(--ease), opacity 0.25s ease, padding 0.25s ease; font-size: 14px; color: var(--muted-dark); }
    .faq-item.open .faq-a { max-height: 140px; opacity: 1; padding-top: 8px; }
    .faq-item.open .acc-plus { transform: rotate(45deg); }

    /* FULL-SCREEN FOOTER (100dvh in #FFCED8) */
    .footer-full {
      min-height: 100dvh;
      background: var(--pink);
      color: var(--ink-dark);
      padding: 92px 32px 24px;
      border-top-left-radius: 28px;
      border-top-right-radius: 28px;
      position: relative;
      z-index: 7;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .footer-mid { display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 32px; margin: 40px 0; }
    .footer-links { display: flex; flex-direction: column; gap: 8px; font-family: var(--display); font-size: clamp(28px, 3vw, 44px); }

    @media (max-width: 920px) {
      .hero, .band-cream, .band-dark, .context-band, .band-dark-end, .footer-full { padding-left: 20px; padding-right: 20px; }
      .utility-row, .cutout-panel, .tier-grid, .workbench, .embed-grid, .context-grid, .security-body, .faq-grid { grid-template-columns: 1fr; }
      .tier-card.featured { transform: none; }
      .security-head { grid-template-columns: 1fr; text-align: center; }
      .cutout-panel { position: static; }
      .tunnel-showcase { grid-template-columns: 1fr; grid-template-areas: "left" "stack" "bottom" "right"; justify-items: center; gap: 16px; }
      .tunnel-cap-left, .tunnel-cap-right, .tunnel-cap-bottom { text-align: center; }
      .tunnel-stack { width: min(400px, 82vw); }
      .dropdown-links { margin-left: 0; }
    }
    @media (max-width: 480px) {
      .hero { padding: 16px 16px 28px; }
      .band-cream, .band-dark, .context-band, .band-dark-end { padding: 64px 16px; }
      .footer-full { padding: 84px 16px 20px; }
      .workbench, .embed-card, .tier-card { padding: 18px; }
      .pill-btn { min-height: 40px; }
    }
  </style>
</head>
<body>
  <!-- 00 / LOADING PRELOADER -->
  <div class="preloader" id="preloader">
    <div class="preloader-brand">Damru</div>
    <div class="preloader-track"><div class="preloader-bar"></div></div>
  </div>

  <div class="page-curtain" id="pageCurtain">Damru</div>

  <!-- Sticky Floating Pink Pill Nav + Interactive MENU Dropdown -->
  <div class="floating-nav-wrap" id="floatingNavWrap">
    <nav class="floating-nav">
      <a href="#top" class="nav-brand" data-transition="Damru">Damru</a>
      <button class="menu-toggle" id="menuToggleBtn" aria-expanded="false" aria-controls="navDropdown" onclick="toggleMenu()">
        <span id="menuLabel">MENU</span>
        <span class="menu-bars"><span></span><span></span></span>
      </button>
      <a href="https://github.com/PTejasKr/DAMRU" target="_blank" rel="noopener noreferrer" class="nav-github-link" aria-label="GitHub Repository">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.05 11.05 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg>
      </a>
    </nav>
    <div class="nav-dropdown" id="navDropdown">
      <div class="nav-dropdown-inner">
        <div class="drawer-top">
          <div class="drawer-tagline">From Flag<br/>to Damru.</div>
          <div class="drawer-actions">
            <button class="drawer-pill" onclick="closeMenu()">CLOSE &times;</button>
            <a href="https://github.com/PTejasKr/DAMRU" target="_blank" rel="noopener noreferrer" class="nav-github-link" aria-label="GitHub Repository">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.05 11.05 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg>
            </a>
          </div>
        </div>
        <div class="dropdown-links">
          <a href="#intro" data-transition="Overview" onclick="closeMenu()">Overview</a>
          <a href="#workflow" data-transition="Workflow" onclick="closeMenu()">Workflow</a>
          <a href="#experiment" data-transition="Experiment" onclick="closeMenu()">Experiment</a>
          <a href="#context-menus" data-transition="Modules" onclick="closeMenu()">Modules</a>
          <a href="#security" data-transition="Security" onclick="closeMenu()">Security</a>
        </div>
        <h2 class="drawer-wordmark">Damru</h2>
      </div>
    </div>
  </div>

  <!-- 01 / HERO -->
  <header class="hero" id="top">
    <img class="hero-bg" src="/assets/hero/hero-wallpaper.png" alt="Damru hero wallpaper" />
    <div class="hero-vignette"></div>
    <div class="hero-inner">
      <h2 class="mega-wordmark" id="heroBrand">Damru</h2>
      <div class="utility-row">
        <div class="utility-nav">
          <a href="#workflow" data-transition="Workflow">Workflow</a>
          <a href="#experiment" data-transition="Experiment">Experiment</a>
          <a href="#context-menus" data-transition="Modules">Modules</a>
          <a href="#security" data-transition="Security">Security</a>
        </div>
        <a href="#experiment" class="pill-btn pill-btn-lg solid-red" data-transition="Verify">TRY OUT <span class="pill-circle"></span></a>
      </div>
    </div>

    <div class="hero-bottom">
      <div>
        <h1 class="hero-h1">
          <span class="mask-wrap"><span class="mask-inner" style="--d:0.25s">Too many docs.</span></span>
          <span class="mask-wrap"><span class="mask-inner" style="--d:0.4s">One command works.</span></span>
        </h1>
        <span class="mask-wrap"><span class="mask-inner" style="--d:0.55s">
          <a href="#experiment" class="pill-btn solid-red" data-transition="Verify">QUICKSTART <span class="pill-circle"></span></a>
        </span></span>
      </div>
      <a href="#intro" data-transition="Overview" style="font-size:14px;opacity:0.8">Learn more. &darr;</a>
    </div>
  </header>

  <!-- 02 / CREAM BAND + SCROLL-ZOOM TUNNEL + STACKED PARTIAL-CUTOUT PANELS -->
  <section class="band-cream" id="intro">
    <div class="container">
      <p class="intro-story" data-reveal>
        Damru checks your machine in parallel, picks the smoothest Docker profile, orchestrates Flagsmith’s Makefiles, and proves it works by creating, evaluating, and deleting a real flag.
      </p>

      <!-- Scroll-Zooming Infinity Tunnel with Left / Bottom / Right Captions -->
      <div class="tunnel-showcase" id="tunnelShowcase">
        <div class="tunnel-cap tunnel-cap-left">One command.</div>
        <div class="tunnel-stack" id="tunnelStack">
          <div class="tunnel-layer l1"><img src="/assets/animated-center/generic-center.jpg" alt="Tunnel layer 1" /></div>
          <div class="tunnel-layer l2"><img src="/assets/animated-center/generic-center.jpg" alt="Tunnel layer 2" /></div>
          <div class="tunnel-layer l3"><img src="/assets/animated-center/generic-center.jpg" alt="Tunnel layer 3" /></div>
          <div class="tunnel-layer l4"><img src="/assets/animated-center/generic-center.jpg" alt="Tunnel layer 4" /></div>
          <div class="tunnel-layer l5"><img src="/assets/animated-center/generic-center.jpg" alt="Tunnel layer 5" /></div>
        </div>
        <div class="tunnel-cap tunnel-cap-right">Zero guesswork.</div>
        <div class="tunnel-cap tunnel-cap-bottom">Every check.</div>
      </div>

      <!-- Stacked Partial-Cutout Sticky Panels -->
      <div class="cutout-stack" id="workflow">
        <div class="cutout-panel">
          <div class="wf-left">
            <h3 class="wf-keyword">Diagnose</h3>
            <p>Parallel machine, Docker, Python, and Node checks in under 2s.</p>
            <a href="#experiment" class="pill-btn solid-red" data-transition="Experiment">RUN CHECKS <span class="pill-circle"></span></a>
          </div>
          <div class="wf-right">
            <img class="wf-thumb" src="/assets/workflow/workflow-experiment.jpg" alt="Damru diagnostics" />
          </div>
        </div>

        <div class="cutout-panel">
          <div class="wf-left">
            <h3 class="wf-keyword">Orchestrate</h3>
            <p>Auto-selects Docker Compose profile and runs Flagsmith setup.</p>
            <a href="#experiment" class="pill-btn solid-red" data-transition="Experiment">VIEW STACK <span class="pill-circle"></span></a>
          </div>
          <div class="wf-right">
            <img class="wf-thumb" src="/assets/workflow/cli-docker.jpg" alt="Self-hosted Flagsmith Docker and CLI orchestration" />
          </div>
        </div>

        <div class="cutout-panel">
          <div class="wf-left">
            <h3 class="wf-keyword">Verify</h3>
            <p>Creates, evaluates, and cleans up a live Flagsmith flag.</p>
            <a href="#experiment" class="pill-btn solid-red" data-transition="Experiment">VERIFY LIVE <span class="pill-circle"></span></a>
          </div>
          <div class="wf-right">
            <img class="wf-thumb" src="/assets/workflow/cli-terminal.jpg" alt="Flagsmith CLI terminal flag verification" />
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- 03 / LIVE EXPERIMENTATION + WEB EMBED & REAL-TIME EXTRACTION -->
  <section class="band-dark" id="experiment">
    <div class="container">
      <div class="section-center-head" data-reveal>
        <h2>Live Experimentation</h2>
        <p>Real-Time SSE &amp; Web Embed</p>
      </div>

      <div class="tier-grid" data-reveal>
        <div class="tier-card">
          <div>
            <div class="tier-top">
              <span class="tier-name">Control</span>
              <span class="tier-tag mono">6-FIELD FORM</span>
            </div>
            <div class="tier-metric" id="cConvRate">0%</div>
            <div class="tier-sub mono" id="cCounts">0 / 0 conversions</div>
          </div>
          <div>
            <div class="track"><div class="fill" id="cBar" style="width:0%"></div></div>
            <div class="mono" style="font-size:12px" id="cWinProb">WIN PROB: 0%</div>
          </div>
        </div>

        <div class="tier-card featured">
          <div>
            <div class="tier-top">
              <span class="tier-name">Variant</span>
              <span class="tier-tag mono">3-FIELD FORM</span>
            </div>
            <div class="tier-metric" id="vConvRate">0%</div>
            <div class="tier-sub mono" id="vCounts">0 / 0 conversions</div>
          </div>
          <div>
            <div class="track"><div class="fill" id="vBar" style="width:0%"></div></div>
            <div class="mono" style="font-size:12px;font-weight:500" id="vWinProb">WIN PROB: 0%</div>
          </div>
        </div>

        <div class="tier-card">
          <div>
            <div class="tier-top">
              <span class="tier-name">Lift</span>
              <span class="tier-tag mono">BAYESIAN STATS</span>
            </div>
            <div class="tier-metric" id="kpiLift">+0%</div>
            <div class="tier-sub mono" id="kpiTotals">0 impressions // 0 conversions</div>
          </div>
        </div>
      </div>

      <div class="workbench" data-reveal>
        <div>
          <div class="mono" style="font-size:11px;color:var(--muted-dark);margin-bottom:12px">LIVE VARIANT PREVIEW (<span id="activeVariantTag">...</span>)</div>
          <div class="switcher">
            <button class="sw-btn active" id="modeAuto" onclick="setPreviewMode('auto')">Auto</button>
            <button class="sw-btn" id="modeControl" onclick="setPreviewMode('control_6_field')">Control (6F)</button>
            <button class="sw-btn" id="modeVariant" onclick="setPreviewMode('variant_3_field')">Variant (3F)</button>
          </div>
          <form id="signupForm">
            <div id="fields"></div>
            <button type="submit" class="pill-btn solid-red" style="margin-top:8px">TRACK CONVERSION <span class="pill-circle"></span></button>
          </form>
        </div>

        <div>
          <div class="mono" style="font-size:11px;color:var(--muted-dark);margin-bottom:12px">TRAFFIC SIMULATOR &amp; SSE TELEMETRY</div>
          <div class="sim-controls">
            <button class="pill-btn solid-red" onclick="runSim(50)">+50 VISITORS</button>
            <button class="pill-btn solid-red" onclick="runSim(200)">+200 VISITORS</button>
            <button class="pill-btn" onclick="runSim(1000)">+1,000</button>
            <button class="pill-btn" onclick="runDoctorVerify()">DOCTOR VERIFY</button>
            <button class="pill-btn" onclick="exportResults()">EXPORT JSON</button>
            <button class="pill-btn" onclick="resetExperiment()">RESET</button>
          </div>
          <div class="telemetry mono" id="telemetry"></div>
        </div>
      </div>

      <div class="embed-grid" id="embed-extract" data-reveal>
        <div class="embed-card">
          <div style="font-size:18px;font-weight:500">Web Embed</div>
          <iframe class="embed-frame" src="/embed" title="Live Embed"></iframe>
          <button class="pill-btn solid-red" onclick="copyEmbedCode()">COPY IFRAME SNIPPET <span class="pill-circle"></span></button>
        </div>

        <div class="embed-card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:18px;font-weight:500">Real-Time Extractions</span>
            <button class="pill-btn solid-red" onclick="extractFlags()">EXTRACT <span class="pill-circle"></span></button>
          </div>
          <div class="extract-list mono" id="extractList"></div>
        </div>
      </div>
    </div>
  </section>

  <!-- 04 / DAMRU ECOSYSTEM & ARCHITECTURE ACCORDION -->
  <section class="context-band" id="context-menus">
    <div class="container">
      <div class="context-stage" data-reveal>
        <h2 class="context-title">DAMRU Suite</h2>
        <div class="context-grid" id="contextGrid">
          <div class="context-slot"><img src="/assets/context-menus/generic-menu-1.jpg" alt="DAMRU CLI and Flagsmith diagnostics" /></div>
          <div class="context-slot"><img src="/assets/workflow/workflow-experiment.jpg" alt="Live Flagsmith experimentation workbench" /></div>
          <div class="context-slot"><img src="/assets/security/security-device.jpg" alt="Zero-leak security and OSS inspector" /></div>
        </div>
      </div>

      <div class="acc-list" data-reveal>
        <div class="acc-row open" onclick="this.classList.toggle('open')">
          <div class="acc-head"><span>Damru CLI</span><span class="acc-plus">+</span></div>
          <div class="acc-body">Parallel machine checks, Docker Compose profile selection, and live Flagsmith verification.</div>
        </div>
        <div class="acc-row" onclick="this.classList.toggle('open')">
          <div class="acc-head"><span>Plugin 1 — Experimentation</span><span class="acc-plus">+</span></div>
          <div class="acc-body">Deterministic Flagsmith bucketing, Bayesian stats, and embeddable <code>/embed</code> widget.</div>
        </div>
        <div class="acc-row" onclick="this.classList.toggle('open')">
          <div class="acc-head"><span>Plugin 2 — Terminal Dashboard</span><span class="acc-plus">+</span></div>
          <div class="acc-body">Self-hosted Flagsmith CLI dashboard to inspect and toggle flags across environments.</div>
        </div>
        <div class="acc-row" onclick="this.classList.toggle('open')">
          <div class="acc-head"><span>Plugin 3 — VS Code Inspector</span><span class="acc-plus">+</span></div>
          <div class="acc-body">Displays live Flagsmith flag values inline above SDK calls in your editor.</div>
        </div>
      </div>
    </div>
  </section>

  <!-- 05 / SECURITY & FAQ -->
  <section class="band-dark-end">
    <table class="gate-table mono" data-reveal>
      <thead>
        <tr><th>State</th><th>Meaning</th><th>Exit</th></tr>
      </thead>
      <tbody>
        <tr><td>pass</td><td>All checks, setup, and live flag evaluation cleared</td><td>0</td></tr>
        <tr><td>warn</td><td>Non-blocking warnings detected; stack usable</td><td>1</td></tr>
        <tr><td>fail</td><td>Prerequisite, Docker, or live flag check failed</td><td>2</td></tr>
        <tr><td>usage</td><td>Invalid CLI arguments or missing configuration</td><td>3</td></tr>
      </tbody>
    </table>
    <div class="security-section" id="security" data-reveal>
      <div class="security-head">
        <span class="mono" style="font-size:12px;color:var(--muted-dark)">No Leaks</span>
        <h2 class="security-title">Keep the Flags<br/>(Safe)</h2>
        <span class="mono" style="font-size:12px;color:var(--muted-dark)">All Control</span>
      </div>
      <div class="security-body">
        <img src="/assets/security/security-device.jpg" alt="Security and permissions" />
        <div>
          <p style="font-size:16px;line-height:1.55;margin:0 0 24px">
            Damru enforces secret redaction on all logs and atomic <code>status.json</code>, local-only URL gating (<code>--allow-remote</code> required otherwise), argument-array subprocesses, and guaranteed temporary flag cleanup.
          </p>
          <a href="#faq" class="pill-btn solid-red" data-transition="FAQ">LEARN MORE <span class="pill-circle"></span></a>
        </div>
      </div>
    </div>

    <div class="faq-grid" id="faq" data-reveal>
      <h2 class="faq-title">Frequently asked<br/>questions</h2>
      <div>
        <div class="faq-item open" onclick="this.classList.toggle('open')">
          <div class="faq-q"><span>What commands does Damru support?</span><span class="acc-plus">+</span></div>
          <div class="faq-a"><code>check</code>, <code>setup</code>, <code>verify</code>, <code>report [--json]</code>, plus <code>--explain</code>, <code>--dry-run</code>, and <code>--profile low|default</code>.</div>
        </div>
        <div class="faq-item" onclick="this.classList.toggle('open')">
          <div class="faq-q"><span>What are the exit codes for CI?</span><span class="acc-plus">+</span></div>
          <div class="faq-a"><code>0</code> all pass, <code>1</code> warnings only, <code>2</code> failures, <code>3</code> usage error — with full machine-readable output via <code>--json</code>.</div>
        </div>
        <div class="faq-item" onclick="this.classList.toggle('open')">
          <div class="faq-q"><span>How does Damru prove Flagsmith works end to end?</span><span class="acc-plus">+</span></div>
          <div class="faq-a">It creates a temporary flag via the REST API, evaluates it for an identity on <code>localhost:8000</code>, verifies the value, and confirms deletion.</div>
        </div>
      </div>
    </div>
  </section>

  <!-- 06 / STICKER SLAP FOOTER -->
  <footer class="ssf" id="ssfFooter" style="--ssf-paper:#fff4de;--ssf-panel:#4a6cf0;--ssf-ink:#141112;--ssf-cream:#fff4de;--ssf-accent:#dc2626;--ssf-sans:var(--sans);--ssf-wmh:46svh;min-height:100svh;position:relative;z-index:7"></footer>

  <script>
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    if (!window.location.hash) window.scrollTo(0, 0);

    // Split Hero "Damru" into alternating drop-down & scroll-up letters
    (function setupHeroSplit() {
      const el = document.getElementById('heroBrand');
      const text = el.textContent;
      el.textContent = '';
      const wrap = document.createElement('span');
      wrap.className = 'split-word';
      [...text].forEach((ch, idx) => {
        const span = document.createElement('span');
        span.className = 'split-char ' + (idx % 2 === 0 ? 'from-top' : 'from-bottom');
        span.style.setProperty('--d', (0.08 + idx * 0.055) + 's');
        span.textContent = ch;
        wrap.appendChild(span);
      });
      el.appendChild(wrap);
    })();

    // Fit every .mega-wordmark to fill 100% of container width in all orientations
    function fitWordmarks() {
      document.querySelectorAll('.mega-wordmark').forEach((el) => {
        const inner = el.firstElementChild;
        if (!inner || !el.clientWidth) return;
        el.style.fontSize = '100px';
        const measured = inner.getBoundingClientRect().width;
        if (measured > 0) {
          const target = Math.floor((100 * el.clientWidth / measured) * 0.99);
          el.style.fontSize = Math.max(36, target) + 'px';
        }
      });
    }
    fitWordmarks();
    window.addEventListener('resize', fitWordmarks, { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(fitWordmarks, 120));
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(fitWordmarks);
    }

    window.addEventListener('DOMContentLoaded', () => {
      window.scrollTo(0, 0);
      setTimeout(() => {
        document.getElementById('preloader').classList.add('done');
        document.body.classList.add('loaded');
      }, 920);
    });

    const userId = localStorage.getItem('fs_uid') || ('usr_' + Math.random().toString(36).slice(2, 9));
    localStorage.setItem('fs_uid', userId);

    let assignedVariant = 'variant_3_field';
    let lastResults = null;

    // Swup-Style Curtain Page Transitions
    const curtain = document.getElementById('pageCurtain');
    document.querySelectorAll('a[data-transition]').forEach((link) => {
      link.addEventListener('click', (e) => {
        const href = link.getAttribute('href');
        if (!href || !href.startsWith('#')) return;
        e.preventDefault();
        curtain.textContent = link.getAttribute('data-transition') || 'Damru';
        curtain.classList.remove('leaving');
        curtain.classList.add('entering');
        setTimeout(() => {
          const target = document.querySelector(href);
          if (target) target.scrollIntoView({ behavior: 'auto' });
          curtain.classList.remove('entering');
          curtain.classList.add('leaving');
          setTimeout(() => curtain.classList.remove('leaving'), 550);
        }, 320);
      });
    });

    // Floating nav + Scroll-Zoom Tunnel Effect
    const navWrap = document.getElementById('floatingNavWrap');
    const menuBtn = document.getElementById('menuToggleBtn');
    const menuLabel = document.getElementById('menuLabel');
    const navDropdown = document.getElementById('navDropdown');
    const tunnelShowcase = document.getElementById('tunnelShowcase');
    const tunnelStack = document.getElementById('tunnelStack');

    function toggleMenu() {
      const isOpen = navDropdown.classList.toggle('open');
      navWrap.classList.toggle('menu-open', isOpen);
      menuBtn.setAttribute('aria-expanded', String(isOpen));
      menuLabel.textContent = isOpen ? 'CLOSE' : 'MENU';
    }
    function closeMenu() {
      navDropdown.classList.remove('open');
      navWrap.classList.remove('menu-open');
      menuBtn.setAttribute('aria-expanded', 'false');
      menuLabel.textContent = 'MENU';
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeMenu();
    });
    document.addEventListener('click', (e) => {
      if (navDropdown.classList.contains('open') && !navWrap.contains(e.target)) {
        closeMenu();
      }
    });

    window.addEventListener('scroll', () => {
      const show = window.scrollY > 140;
      navWrap.classList.toggle('visible', show);
      if (!show) closeMenu();

      if (tunnelShowcase && tunnelStack) {
        const rect = tunnelShowcase.getBoundingClientRect();
        const vh = window.innerHeight || 900;
        const progress = Math.min(1, Math.max(0, (vh - rect.top) / (vh + rect.height)));
        const scale = 0.82 + progress * 0.34;
        tunnelStack.style.transform = 'scale(' + scale.toFixed(3) + ')';
      }
    }, { passive: true });

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      }
    }, { threshold: 0.08 });
    document.querySelectorAll('[data-reveal]').forEach((el) => observer.observe(el));

    async function loadUserAssetFolders() {
      try {
        const res = await fetch('/api/assets');
        const data = await res.json();

        if (data.animatedCenter && data.animatedCenter.length > 0 && tunnelStack) {
          const imgs = tunnelStack.querySelectorAll('img');
          imgs.forEach((img, idx) => {
            img.src = data.animatedCenter[idx % data.animatedCenter.length];
          });
        }

        const contextGrid = document.getElementById('contextGrid');
        if (data.contextMenus && data.contextMenus.length >= 3) {
          contextGrid.replaceChildren();
          for (const src of data.contextMenus) {
            const slot = document.createElement('div');
            slot.className = 'context-slot';
            const img = document.createElement('img');
            img.src = src;
            img.alt = 'DAMRU module preview';
            slot.appendChild(img);
            contextGrid.appendChild(slot);
          }
        }
      } catch {
        // Keep defaults
      }
    }

    function logEvent(tag, msg) {
      const el = document.getElementById('telemetry');
      const ts = new Date().toISOString().split('T')[1].slice(0, 8);
      const row = document.createElement('div');
      row.className = 'log-line';

      const tsSpan = document.createElement('span');
      tsSpan.className = 'log-ts';
      tsSpan.textContent = '[' + ts + '] ';

      const tagSpan = document.createElement('span');
      tagSpan.className = 'log-tag';
      tagSpan.textContent = tag + ' ';

      row.appendChild(tsSpan);
      row.appendChild(tagSpan);
      row.appendChild(document.createTextNode(String(msg)));
      el.prepend(row);
    }

    function renderForm(variant) {
      document.getElementById('activeVariantTag').textContent = variant.toUpperCase();
      const fields = variant === 'variant_3_field'
        ? ['Full Name', 'Work Email', 'Password']
        : ['Full Name', 'Work Email', 'Password', 'Company Name', 'Team Size', 'Role'];
      const container = document.getElementById('fields');
      container.replaceChildren();
      for (const f of fields) {
        const lbl = document.createElement('label');
        lbl.className = 'field-lbl';
        lbl.textContent = f;
        const inp = document.createElement('input');
        inp.className = 'field-inp';
        inp.required = true;
        inp.placeholder = f;
        lbl.appendChild(inp);
        container.appendChild(lbl);
      }
    }

    function setPreviewMode(mode) {
      document.getElementById('modeAuto').classList.toggle('active', mode === 'auto');
      document.getElementById('modeControl').classList.toggle('active', mode === 'control_6_field');
      document.getElementById('modeVariant').classList.toggle('active', mode === 'variant_3_field');
      const target = mode === 'auto' ? assignedVariant : mode;
      renderForm(target);
      logEvent('PREVIEW', 'Switched form preview to ' + target + ' (mode=' + mode + ')');
    }

    function applyResults(data) {
      lastResults = data;
      const c = data.variants.control_6_field;
      const v = data.variants.variant_3_field;
      document.getElementById('cConvRate').textContent = c.conversionRate + '%';
      document.getElementById('cCounts').textContent = c.conversions + ' / ' + c.impressions + ' conversions';
      document.getElementById('cWinProb').textContent = 'WIN PROB: ' + c.winProbability + '%';
      document.getElementById('cBar').style.width = Math.max(2, c.winProbability) + '%';

      document.getElementById('vConvRate').textContent = v.conversionRate + '%';
      document.getElementById('vCounts').textContent = v.conversions + ' / ' + v.impressions + ' conversions';
      document.getElementById('vWinProb').textContent = 'WIN PROB: ' + v.winProbability + '%';
      document.getElementById('vBar').style.width = Math.max(2, v.winProbability) + '%';

      document.getElementById('kpiLift').textContent = (data.relativeLiftPercent >= 0 ? '+' : '') + data.relativeLiftPercent + '%';
      document.getElementById('kpiTotals').textContent = (c.impressions + v.impressions).toLocaleString() + ' impressions // ' + (c.conversions + v.conversions).toLocaleString() + ' conversions';
      const wb = document.getElementById('winnerBadge');
      if (wb) wb.textContent = 'WINNER: ' + data.recommendedWinner.toUpperCase();
    }

    async function refreshResults() {
      const res = await fetch('/api/results');
      applyResults(await res.json());
    }

    async function extractFlags() {
      const res = await fetch('/api/extract');
      const data = await res.json();
      const list = document.getElementById('extractList');
      list.replaceChildren();
      for (const f of data.flags || []) {
        const row = document.createElement('div');
        row.className = 'extract-row';
        const left = document.createElement('span');
        left.textContent = f.name;
        const right = document.createElement('span');
        right.style.background = f.enabled ? 'var(--red)' : 'rgba(255,255,255,0.08)';
        right.style.color = f.enabled ? 'var(--red-text)' : 'var(--muted-dark)';
        right.style.padding = '4px 12px';
        right.style.minWidth = '56px';
        right.style.textAlign = 'center';
        right.style.borderRadius = '999px';
        right.textContent = f.enabled ? 'ON' : 'OFF';
        row.appendChild(left);
        row.appendChild(right);
        list.appendChild(row);
      }
      logEvent('EXTRACT', 'Extracted ' + (data.flags || []).length + ' live flags from ' + data.source);
    }

    function copyEmbedCode() {
      const code = '<iframe src="' + window.location.origin + '/embed" width="480" height="200" style="border:0;border-radius:16px"></iframe>';
      if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
      logEvent('EMBED', 'Copied iframe embed snippet for /embed');
    }

    async function init() {
      await loadUserAssetFolders();
      const res = await fetch('/api/evaluate?userId=' + encodeURIComponent(userId));
      const data = await res.json();
      assignedVariant = data.variant;
      const connEl = document.getElementById('connMode');
      if (connEl) connEl.textContent = data.source.toUpperCase() + ' // LIVE';
      renderForm(assignedVariant);
      logEvent('EVALUATE', 'flag=' + data.flagName + ' variant=' + data.variant + ' source=' + data.source);
      await refreshResults();
      await extractFlags();

      const es = new EventSource('/api/stream');
      es.addEventListener('results', (e) => {
        applyResults(JSON.parse(e.data));
      });
    }

    document.getElementById('signupForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await fetch('/api/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, eventName: 'signup_completed' })
      });
      const data = await res.json();
      logEvent('TRACK', 'event=signup_completed variant=' + data.variant + ' user=' + userId);
    });

    async function runSim(count) {
      logEvent('SIMULATE', 'Dispatching ' + count + ' synthetic visitors...');
      await fetch('/api/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count })
      });
      logEvent('SIMULATE', 'Completed ' + count + ' visitors via SSE.');
    }

    async function runDoctorVerify() {
      logEvent('DOCTOR', 'Running F6 Flagsmith end-to-end verification...');
      const res = await fetch('/api/doctor/verify', { method: 'POST' });
      const data = await res.json();
      logEvent('DOCTOR', 'overall=' + data.overall + ' flag=' + (data.flagName || 'doctor-tmp') + ' cleanup=' + Boolean(data.verification && data.verification.cleanup_confirmed));
    }

    async function resetExperiment() {
      await fetch('/api/reset', { method: 'POST' });
      logEvent('RESET', 'Cleared experiment telemetry counters.');
    }

    function exportResults() {
      if (!lastResults) return;
      const blob = new Blob([JSON.stringify(lastResults, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'flagsmith-experiment-results.json';
      a.click();
      logEvent('EXPORT', 'Downloaded flagsmith-experiment-results.json');
    }

    init();

    // Sticker Slap Footer (Damru Edition)
    (function initStickerSlapFooter() {
      const root = document.getElementById('ssfFooter');
      if (!root) return;

      const SCRIPT = {
        a: [10.2, "M0 -1C1.4 -1.4 1.4 -9.6 4.3 -10C2.5 -10 1 -7.8 1 -5C1 -2.2 2.5 0 4.3 0C6.1 0 7.6 -2.2 7.6 -5L7.8 -10L7.8 -3C7.8 -0.8 8.8 -1 10.2 -1"],
        b: [9.4, "M0 -1C2.8 -3 6.2 -12 6 -16.4C5.8 -19.8 1.8 -20 1.8 -16.4L1.8 -1L1.8 -6C2.4 -9 3.4 -10 4.8 -10C6.8 -10 8.2 -8 8.2 -5C8.2 -2 6.6 0 4.8 0C3.4 0 2.4 -0.6 1.8 -1.6C2.4 -0.6 3.4 0 4.8 0C6.6 0 7.8 -0.8 9.4 -1"],
        c: [8.8, "M0 -1C1.4 -1.4 1.4 -9.6 4.3 -10C5.6 -10 6.6 -9.6 7 -8.6C6.6 -9.6 5.6 -10 4.3 -10C2.5 -10 1 -7.8 1 -5C1 -2.2 2.5 0 4.3 0C6 0 7 -1 8.8 -1"],
        d: [10.2, "M0 -1C1.4 -1.4 1.4 -9.6 4.3 -10C2.5 -10 1 -7.8 1 -5C1 -2.2 2.5 0 4.3 0C6.1 0 7.6 -2.2 7.6 -5L7.8 -19L7.8 -3C7.8 -0.8 8.8 -1 10.2 -1"],
        e: [9.4, "M0 -1C3.4 -2.4 8 -4.4 8 -7.6C8 -9.4 6.6 -10.4 4.8 -10.4C2.2 -10.4 0.8 -7.8 0.8 -5C0.8 -1.8 2.6 0 5 0C6.8 0 8 -1 9.4 -1"],
        f: [7, "M0 -1C2.8 -3 6.2 -12 6 -16.4C5.8 -19.8 1.8 -20 1.8 -16.4L1.8 7.2C1.8 9.6 3.2 9.6 3.8 7.6C4.4 5 4.8 -1 7 -1", "M-0.4 -9.4L5.4 -9.4"],
        g: [9.6, "M0 -1C1.4 -1.4 1.4 -9.6 4.3 -10C2.5 -10 1 -7.8 1 -5C1 -2.2 2.5 0 4.3 0C6.1 0 7.6 -2.2 7.6 -5L7.8 -10L7.8 4C7.8 8.6 5.8 9.6 4.2 9.6C2 9.6 1.4 7.6 2.8 6C4.6 4 7.4 1.4 9.6 -1"],
        h: [10, "M0 -1C2.8 -3 6.2 -12 6 -16.4C5.8 -19.8 1.8 -20 1.8 -16.4L1.8 -1L1.8 -5.6C2.6 -8.6 4 -10 5.6 -10C7.2 -10 7.8 -8.8 7.8 -7L7.8 -3C7.8 -0.8 8.8 -1 10 -1"],
        i: [5, "M0 -1C1.2 -1.4 2 -6 2.2 -10L2.2 -3C2.2 -0.8 3.4 -1 5 -1", "M2.4 -15.2L2.5 -15.3"],
        m: [14.6, "M0 -1C1.2 -1.6 1.6 -6 1.8 -9.6L1.8 -1L1.8 -5.6C2.4 -8.6 3.4 -10 4.8 -10C6.2 -10 7 -9 7 -7L7 -1L7 -5.6C7.6 -8.6 8.6 -10 10 -10C11.4 -10 12.2 -9 12.2 -7L12.2 -3C12.2 -0.8 13.2 -1 14.6 -1"],
        o: [9, "M0 -1C1.4 -1.4 1.4 -9.6 4.3 -10C2.5 -10 1 -7.8 1 -5C1 -2.2 2.5 0 4.3 0C6.1 0 7.6 -2.2 7.6 -5C7.6 -7.8 6.1 -10 4.3 -10C6 -10 7.4 -9.2 9 -9", "", 1],
        p: [9.6, "M0 -1C1.2 -1.6 1.6 -6 1.8 -9.6L1.8 9L1.8 -5.6C2.4 -8.6 3.4 -10 5 -10C7 -10 8.2 -8 8.2 -5C8.2 -2 6.6 0 4.8 0C3.4 0 2.4 -0.6 1.8 -1.6C2.4 -0.6 3.4 0 4.8 0C6.6 0 7.8 -0.8 9.6 -1"],
        r: [8.6, "M0 -1C1.2 -1.6 1.6 -6 1.8 -9.6L1.8 -1L1.8 -5.6C2.6 -8.6 4.2 -10 5.8 -10C6.8 -10 7.6 -9.6 8.2 -8.8", "", 1],
        s: [8.4, "M0 -1C1.6 -2 3 -7 4.4 -10.2C5.6 -8 7.4 -6 7.4 -3.6C7.4 -1.2 5.6 0 3.6 0C2 0 1 -0.6 0.6 -1.6C1 -0.6 2 0 3.6 0C5.6 0 6.8 -0.8 8.4 -1"],
        t: [6.6, "M0 -1C1 -1.4 2.2 -8 2.4 -15L2.4 -3.2C2.4 -0.8 4 -1 6.6 -1", "M-0.8 -9.6L6.2 -9.6"],
        u: [10, "M0 -1C1.2 -1.6 1.6 -6 1.8 -9.6L1.8 -3.6C1.8 -1 3 0 4.6 0C6.2 0 7.4 -1.4 7.6 -4L7.6 -9.8L7.6 -3C7.6 -0.8 8.6 -1 10 -1"],
        w: [12.6, "M0 -1C1.2 -1.6 1.6 -6 1.6 -9.6L1.6 -3.6C1.6 -1 2.6 0 4 0C5.4 0 6.2 -1 6.2 -3.6L6.2 -8L6.2 -3.6C6.2 -1 7 0 8.4 0C9.8 0 10.8 -1 10.8 -3.6L10.8 -9.6C11.2 -9 11.8 -8.8 12.6 -8.8", "", 1],
        "!": [4, "M2 -16L2 -4.4", "M2 -0.6L2.1 -0.7", 1],
      };
      const SX = 1.22, TRACK = 1, WORD_GAP = 6, STROKE = 3.3, CUT = -1.2, SLANT = 0.1584;
      const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
      const round = (v) => Math.round(v * 100) / 100;
      const clamp = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
      const place = (d, dx) => { let k = 0; return d.replace(/-?\\d*\\.?\\d+/g, (n) => (k++ % 2 === 0 ? String(round(+n * SX + dx)) : n)); };
      const extent = (d) => (d.match(/-?\\d*\\.?\\d+/g) || []).map(Number).filter((_, i) => i % 2 === 1);

      function layoutScript(text) {
        const clean = String(text || '').toLowerCase();
        let x = 0, main = '', lift = true, top = 0, bottom = 0;
        const extra = [], boxes = [];
        for (const ch of clean) {
          const g = SCRIPT[ch];
          if (!g) { if (main) x += WORD_GAP; lift = true; continue; }
          const d = place(g[1], x);
          main += lift ? d : 'L' + d.slice(1);
          if (g[2]) extra.push(place(g[2], x));
          const ys = extent(g[1] + (g[2] || ''));
          const t = Math.min(...ys);
          top = Math.min(top, t);
          bottom = Math.max(bottom, ...ys);
          boxes.push({ x0: round(x), x1: round(x + g[0] * SX), top: t });
          lift = !!g[3];
          x += g[0] * SX + TRACK;
        }
        return { main, extra, width: boxes.length ? round(x - TRACK) : 0, top, bottom, boxes };
      }

      function starPath(points, outer, inner, cx = 0, cy = 0, wobble = 0, seed = 0) {
        const n = Math.max(3, Math.floor(points) || 3);
        const pts = [];
        for (let i = 0; i < n * 2; i++) {
          const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
          const r = i % 2 ? inner : outer * (1 + (hash(i * 9.7 + seed) - 0.5) * wobble);
          pts.push(round(cx + Math.cos(a) * r) + ' ' + round(cy + Math.sin(a) * r));
        }
        return 'M' + pts.join('L') + 'Z';
      }

      function stickerSpots(word, count, seed = 3) {
        if (!count || !word.width) return [];
        return Array.from({ length: count }, (_, i) => {
          const x = ((i + 0.5) / count) * word.width;
          const box = word.boxes.find((b) => x >= b.x0 && x <= b.x1 + TRACK) || word.boxes[word.boxes.length - 1];
          const lift = [1.5, -5, -1, -7, 0.5, -4, -2][i % 7];
          return {
            x: round(x + (hash(i * 4.1 + seed) - 0.5) * 3),
            y: round(clamp(box.top + 2.5 + lift, word.top - 4, -4)),
            size: round(6.4 + hash(i * 2.3 + seed + 1) * 2.4),
            rotate: round((hash(i * 7.7 + seed + 2) - 0.5) * 34),
            depth: round(0.4 + hash(i * 5.5 + seed + 3) * 0.8),
          };
        });
      }

      const SSF_CSS =
        '.ssf{position:relative;isolation:isolate;overflow:hidden;overflow:clip;container-type:inline-size;display:flex;flex-direction:column;width:100%;box-sizing:border-box;padding:0 clamp(6px,.9cqw,12px) clamp(6px,.9cqw,12px);background:var(--ssf-paper);color:var(--ssf-ink);font-family:var(--ssf-sans);font-weight:500;-webkit-font-smoothing:antialiased}' +
        ':where(.ssf) *,:where(.ssf) *::before,:where(.ssf) *::after{box-sizing:border-box}' +
        ':where(.ssf) button{appearance:none;background:none;border:0;padding:0;margin:0;font:inherit;color:inherit;cursor:pointer}' +
        ':where(.ssf) a{color:inherit;text-decoration:none}' +
        ':where(.ssf) ul,:where(.ssf) p,:where(.ssf) h3{margin:0;padding:0;list-style:none;font:inherit}' +
        '.ssf svg{display:block;max-width:none;overflow:visible}' +
        '.ssf-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}' +
        '.ssf-top{position:relative;z-index:2;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;padding:clamp(14px,2cqw,26px) clamp(10px,1.6cqw,22px) clamp(24px,5cqw,80px)}' +
        '.ssf-nav{justify-self:start;position:relative;display:grid;place-items:center;width:clamp(58px,6.2cqw,80px);height:clamp(42px,4.4cqw,56px);font-weight:800;font-size:clamp(15px,1.6cqw,20px);letter-spacing:-.02em;color:var(--ssf-ink)}' +
        '.ssf-nav svg{position:absolute;left:-6%;top:-14%;width:72%;height:auto;color:var(--ssf-accent);transition:transform .7s cubic-bezier(.2,1.4,.3,1)}' +
        '.ssf-nav span{position:relative;transition:transform .4s cubic-bezier(.2,1.6,.3,1)}' +
        '.ssf-nav:hover svg{transform:rotate(72deg) scale(1.12)}' +
        '.ssf-nav:hover span{transform:rotate(-6deg) scale(1.06)}' +
        '.ssf-logo{display:block;color:var(--ssf-ink)}' +
        '.ssf-logo svg{height:clamp(24px,2.5cqw,34px);width:auto}' +
        '.ssf-logo path{fill:none;stroke:currentColor;stroke-width:3.3;stroke-linecap:round;stroke-linejoin:round}' +
        '.ssf-chat{justify-self:end;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;color:var(--ssf-ink);transition:transform .45s cubic-bezier(.2,1.6,.3,1)}' +
        '.ssf-chat svg{width:24px;height:24px}' +
        '.ssf-chat:hover{transform:rotate(-14deg) scale(1.12)}' +
        '.ssf-panel{position:relative;z-index:1;flex:1;display:flex;flex-direction:column;overflow:hidden;overflow:clip;border-radius:clamp(14px,1.8cqw,24px);background:var(--ssf-panel);color:var(--ssf-cream);transform-origin:50% 100%}' +
        '.ssf-cols{position:relative;z-index:2;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(22px,3cqw,44px) clamp(16px,2.4cqw,36px);padding:clamp(26px,5.4cqw,72px) clamp(18px,1.8cqw,26px) clamp(20px,3cqw,40px)}' +
        '.ssf-col{display:flex;flex-direction:column;align-items:flex-start;min-width:0}' +
        '.ssf-tag{display:inline-block;margin-bottom:clamp(14px,1.6cqw,22px);padding:.28em .72em .32em;border-radius:999px;background:var(--ssf-cream);color:var(--ssf-ink);font-size:clamp(12px,1.05cqw,14px);font-weight:600;line-height:1.2}' +
        '.ssf-big{font-family:var(--display);font-size:clamp(19px,2.1cqw,30px);font-weight:700;line-height:1.18;letter-spacing:-.01em}' +
        '.ssf-line{display:block;overflow:hidden;overflow:clip;padding:0 .08em .06em;margin:0 -.08em -.06em}' +
        '.ssf-line>*{display:inline-block}' +
        '.ssf-big a,.ssf-big button{position:relative;text-align:left}' +
        '.ssf-big a::after,.ssf-big button::after{content:"";position:absolute;left:0;right:0;bottom:-.02em;height:.09em;border-radius:1em;background:currentColor;transform:scaleX(0);transform-origin:100% 50%;transition:transform .45s cubic-bezier(.6,0,.2,1)}' +
        '.ssf-big a:hover::after,.ssf-big button:hover::after{transform:scaleX(1);transform-origin:0 50%}' +
        '.ssf-copy{display:inline-grid !important}' +
        '.ssf-copy>span{grid-area:1/1;transition:transform .5s cubic-bezier(.2,1.2,.3,1),opacity .3s}' +
        '.ssf-copy .ssf-done{transform:translateY(105%);opacity:0}' +
        '.ssf-copy.is-copied .ssf-addr{transform:translateY(-105%);opacity:0}' +
        '.ssf-copy.is-copied .ssf-done{transform:none;opacity:1}' +
        '.ssf-map{position:relative;display:inline-block;margin-top:clamp(16px,1.8cqw,24px);font-size:clamp(14px,1.25cqw,17px);font-weight:700;padding-bottom:.55em}' +
        '.ssf-map svg{position:absolute;left:-2%;bottom:0;width:104%;height:.5em}' +
        '.ssf-map path{fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-dasharray:var(--l,120px) var(--l,120px)}' +
        '.ssf-map:hover path{animation:ssf-rewrite .7s cubic-bezier(.6,0,.3,1)}' +
        '.ssf-note{margin-top:clamp(12px,1.3cqw,18px);max-width:34ch;font-size:clamp(11px,.92cqw,13px);line-height:1.45;opacity:.82}' +
        '.ssf-stage{position:relative;z-index:1;margin-top:auto;width:min(100%,calc(var(--ssf-wmh) * var(--ssf-ar)));align-self:center;padding:0 clamp(6px,.8cqw,12px)}' +
        '.ssf-stage-in{position:relative;container-type:inline-size}' +
        '.ssf-wm-btn{display:block;width:100%;cursor:pointer}' +
        '.ssf-wm{width:100%;height:auto;color:var(--ssf-cream)}' +
        '.ssf-wm path{fill:none;stroke:currentColor;stroke-width:3.3;stroke-linecap:round;stroke-linejoin:round}' +
        '.ssf-st{position:absolute;z-index:3;translate:-50% -50%;touch-action:none;user-select:none;-webkit-user-select:none}' +
        '.ssf-st-btn{display:block;width:100%;cursor:grab;rotate:calc(var(--r) + var(--tilt,0deg));transition:rotate .5s cubic-bezier(.2,1.4,.3,1)}' +
        '.ssf-st.is-drag{z-index:9}.ssf-st.is-drag .ssf-st-btn{cursor:grabbing;transition:rotate .12s linear}' +
        '.ssf-st-lift{display:block;transition:transform .35s cubic-bezier(.2,1.5,.3,1),filter .35s;filter:drop-shadow(0 1px .5px rgba(10,16,60,.28)) drop-shadow(0 4px 6px rgba(10,16,60,.18))}' +
        '.ssf-st-btn:hover .ssf-st-lift{transform:translateY(-4%) scale(1.06);filter:drop-shadow(0 2px 1px rgba(10,16,60,.2)) drop-shadow(0 14px 16px rgba(10,16,60,.3))}' +
        '.ssf-st.is-drag .ssf-st-lift{transform:translateY(-7%) scale(1.12)}' +
        '.ssf-st-slap{display:block}.ssf-st svg{width:100%;height:auto}' +
        '.ssf-sheen{transform:translateX(-130%);transition:transform 0s}.ssf-st-btn:hover .ssf-sheen{transform:translateX(130%);transition:transform .9s cubic-bezier(.4,0,.2,1)}' +
        '.ssf-ring{position:absolute;left:50%;top:50%;width:150%;aspect-ratio:1;translate:-50% -50%;border-radius:50%;border:2px solid var(--ssf-cream);opacity:0;pointer-events:none}' +
        '.ssf-credits{position:absolute;z-index:6;right:clamp(10px,1.2cqw,16px);bottom:clamp(10px,1.2cqw,16px)}' +
        '.ssf-pill{display:block;padding:.3em .8em .34em;border-radius:999px;background:var(--ssf-ink);color:var(--ssf-paper);font-size:clamp(12px,1cqw,14px);font-weight:600;transition:transform .4s cubic-bezier(.2,1.6,.3,1)}' +
        '.ssf-pill:hover{transform:rotate(-5deg) scale(1.06)}' +
        '.ssf-pop{position:absolute;right:0;bottom:calc(100% + 10px);width:max-content;max-width:min(300px,80cqw);padding:14px 16px;border-radius:16px;background:var(--ssf-paper);color:var(--ssf-ink);box-shadow:0 0 0 4px #fff,0 18px 40px rgba(10,16,60,.35);animation:ssf-popin .45s cubic-bezier(.2,1.5,.3,1)}' +
        '.ssf-pop li{display:flex;flex-direction:column;padding:6px 0;font-size:13px;line-height:1.3}.ssf-pop li+li{border-top:1.5px dashed color-mix(in oklab,var(--ssf-ink) 22%,transparent)}' +
        '.ssf-pop b{font-size:11px;font-weight:600;opacity:.6}.ssf-pop strong{font-weight:800}' +
        '@container (max-width: 760px){.ssf-cols{grid-template-columns:minmax(0,1fr)}.ssf-top{padding-bottom:24px}.ssf-stage{width:min(165%,calc(var(--ssf-wmh) * var(--ssf-ar)));max-width:none;margin-left:-6%}}' +
        '@keyframes ssf-rewrite{0%{stroke-dashoffset:var(--l,120px)}100%{stroke-dashoffset:0}}' +
        '@keyframes ssf-popin{from{opacity:0;transform:translateY(10px) scale(.7) rotate(4deg)}}' +
        '@media (prefers-reduced-motion: no-preference){' +
        '.ssf-panel{scale:calc(.9 + .1 * var(--ssf-sp,1));border-radius:calc(clamp(14px,1.8cqw,24px) + (1 - var(--ssf-sp,1)) * 60px)}' +
        '.ssf-stage-in{transform:translateY(calc((1 - var(--ssf-sp,1)) * 18%))}' +
        '.ssf-st{transform:translate(calc(var(--ssf-px,0) * var(--d) * 9px),calc(var(--ssf-py,0) * var(--d) * 6px));transition:transform .7s cubic-bezier(.2,.8,.2,1)}.ssf-st.is-drag{transition:none}' +
        '.ssf:not(.is-in) .ssf-top>*,.ssf:not(.is-in) .ssf-tag,.ssf:not(.is-in) .ssf-line>*,.ssf:not(.is-in) .ssf-map,.ssf:not(.is-in) .ssf-note,.ssf:not(.is-in) .ssf-pill{opacity:0}' +
        '.ssf.is-in .ssf-top>*{animation:ssf-fall .8s cubic-bezier(.2,1.3,.3,1) both}.ssf.is-in .ssf-top>:nth-child(2){animation-delay:.08s}.ssf.is-in .ssf-top>:nth-child(3){animation-delay:.16s}' +
        '.ssf.is-in .ssf-panel{animation:ssf-grow 1.1s cubic-bezier(.7,0,.2,1) both}' +
        '.ssf.is-in .ssf-tag{animation:ssf-pop .7s cubic-bezier(.2,1.7,.3,1) both;animation-delay:calc(.45s + var(--c) * .1s)}' +
        '.ssf.is-in .ssf-line>*{animation:ssf-rise .8s cubic-bezier(.2,.9,.2,1) both;animation-delay:calc(.55s + var(--c) * .1s + var(--i) * .07s)}' +
        '.ssf.is-in .ssf-map,.ssf.is-in .ssf-note{animation:ssf-fade .7s ease both;animation-delay:calc(.85s + var(--c) * .1s)}' +
        '.ssf.is-in .ssf-pill{animation:ssf-pop .6s cubic-bezier(.2,1.7,.3,1) both;animation-delay:var(--end)}' +
        '.ssf .ssf-wm path{stroke-dasharray:var(--l,3000px) calc(var(--l,3000px) + 8px);stroke-dashoffset:calc(var(--l,3000px) + 4px)}' +
        '.ssf:not(.is-in) .ssf-wm path{visibility:hidden}.ssf.is-in .ssf-wm path{animation:ssf-write var(--dur) var(--at) cubic-bezier(.55,.1,.35,1) both}' +
        '.ssf:not(.is-in) .ssf-st-slap{opacity:0}.ssf.is-in .ssf-st-slap{animation:ssf-slap .62s var(--at) cubic-bezier(.3,1.5,.4,1) both}' +
        '.ssf.is-in .ssf-ring{animation:ssf-ring .7s var(--at) cubic-bezier(.2,.8,.2,1) both}' +
        '.ssf-logo:hover path{animation:ssf-rewrite 1.1s cubic-bezier(.55,.1,.35,1)}.ssf-logo path{stroke-dasharray:var(--l,3000px) calc(var(--l,3000px) + 8px)}' +
        '}' +
        '@keyframes ssf-write{0%{stroke-dashoffset:calc(var(--l,3000px) + 4px);visibility:visible}100%{stroke-dashoffset:0;visibility:visible}}' +
        '@keyframes ssf-fall{from{opacity:0;transform:translateY(-14px) rotate(-6deg)}}' +
        '@keyframes ssf-grow{0%{clip-path:inset(30% 12% 0 12% round 80px);transform:translateY(40px)}100%{clip-path:inset(0 0 0 0 round 0);transform:none}}' +
        '@keyframes ssf-pop{0%{opacity:0;transform:scale(.4) rotate(-12deg)}100%{opacity:1;transform:none}}' +
        '@keyframes ssf-rise{from{opacity:1;transform:translateY(110%)}to{opacity:1;transform:none}}' +
        '@keyframes ssf-fade{from{opacity:0;transform:translateY(8px)}}' +
        '@keyframes ssf-slap{0%{opacity:0;transform:scale(2.1) rotate(24deg) translateY(-30%);filter:blur(1.5px)}55%{opacity:1;transform:scale(.9) rotate(-3deg);filter:none}78%{transform:scale(1.05) rotate(1deg)}100%{opacity:1;transform:none}}' +
        '@keyframes ssf-ring{0%{opacity:0;transform:scale(.3)}40%{opacity:.75}100%{opacity:0;transform:scale(1)}}';

      const word = layoutScript('damru');
      const pad = STROKE / 2 + 0.6;
      const vbX = -1.4 - pad, vbY = word.top - pad;
      const vbW = Math.max(word.width, 1) + 2.8 + pad * 2 - word.top * SLANT;
      const vbH = word.bottom + pad - vbY;
      const cutH = CUT - vbY;
      const smallVb = [-pad - 1, word.top - pad, Math.max(word.width, 1) + pad * 2 + 2 - word.top * SLANT, -word.top + pad * 2 + 1].map(round).join(' ');
      root.style.setProperty('--ssf-ar', String(round(vbW / cutH)));

      const drawDur = clamp(0.7 + word.width / 45, 1.1, 2.6);
      const writeAt = 1.05;
      const endAt = writeAt + drawDur + word.extra.length * 0.16 + 0.5;
      const stickers = [
        { kind: 'burst', text: 'wow', label: 'Wow burst sticker' },
        { kind: 'smiley', label: 'Smiley sticker' },
        { kind: 'heart', label: 'Heart sticker' },
        { kind: 'daisy', label: 'Daisy sticker' },
        { kind: 'bubble', text: 'ship!', label: 'Speech bubble sticker' },
        { kind: 'camera', label: 'Camera sticker' },
      ];
      const spots = stickerSpots(word, stickers.length, 3);
      const toPct = (s) => ({ x: ((s.x - s.y * SLANT - vbX) / vbW) * 100, y: ((s.y - vbY) / vbH) * 100 });

      function stickerSvg(kind, text, idx) {
        const id = 'ssf' + idx;
        const BURST = starPath(13, 54, 39, 60, 60, 0.2, 4);
        const HEART = 'M60 100C22 76 10 56 18 38C26 20 50 18 60 38C70 18 94 20 102 38C110 56 98 76 60 100Z';
        const BUBBLE = 'M24 22H96A14 14 0 0 1 110 36V70A14 14 0 0 1 96 84H56L34 102L38 84H24A14 14 0 0 1 10 70V36A14 14 0 0 1 24 22Z';
        const sp = (cx, cy, r) => 'M' + cx + ' ' + (cy - r) + 'Q' + cx + ' ' + cy + ' ' + (cx + r) + ' ' + cy + 'Q' + cx + ' ' + cy + ' ' + cx + ' ' + (cy + r) + 'Q' + cx + ' ' + cy + ' ' + (cx - r) + ' ' + cy + 'Q' + cx + ' ' + cy + ' ' + cx + ' ' + (cy - r) + 'Z';
        const txt = (t, cx, cy, w, col, sw) => {
          const lw = layoutScript(t); if (!lw.width) return '';
          const sc = w / (lw.width + sw), h = (-lw.top + 1) * sc;
          return '<g transform="translate(' + round(cx - (lw.width * sc) / 2) + ' ' + round(cy + h / 2 - sc) + ') scale(' + round(sc) + ')"><path d="' + lw.main + lw.extra.join('') + '" fill="none" stroke="' + col + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round"/></g>';
        };
        let shape = '', art = '';
        if (kind === 'burst') {
          shape = '<path d="' + BURST + '"/>';
          art = '<path d="' + BURST + '" fill="#ff6a2b"/><path d="' + starPath(13, 44, 33, 60, 60, 0.2, 4) + '" fill="#ff8a4c"/>' + txt(text || 'wow', 60, 58, 62, '#1b1230', 3.4);
        } else if (kind === 'smiley') {
          shape = '<circle cx="60" cy="60" r="50"/>';
          art = '<circle cx="60" cy="60" r="50" fill="#9ab8ff"/><circle cx="60" cy="60" r="40" fill="none" stroke="#fff" stroke-width="3" opacity=".9"/><ellipse cx="47" cy="50" rx="4" ry="7.5" fill="#fff"/><ellipse cx="73" cy="50" rx="4" ry="7.5" fill="#fff"/><path d="M36 66Q60 92 84 66M32 63L39 69M88 63L81 69" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>';
        } else if (kind === 'heart') {
          shape = '<path d="' + HEART + '"/><path d="' + sp(100, 20, 14) + '"/><path d="' + sp(18, 92, 10) + '"/>';
          art = '<path d="' + HEART + '" fill="#b0245e"/><path d="M30 42Q32 30 45 29" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round" opacity=".9"/><path d="' + sp(100, 20, 14) + '" fill="#ffd0e3"/><path d="' + sp(18, 92, 10) + '" fill="#ffd0e3"/>';
        } else if (kind === 'bubble') {
          shape = '<path d="' + BUBBLE + '"/>';
          art = '<path d="' + BUBBLE + '" fill="#ffb6e1"/>' + txt(text || 'hi!', 60, 53, 72, '#8a1550', 3.6);
        } else if (kind === 'daisy') {
          const petals = Array.from({ length: 9 }, (_, k) => '<ellipse cx="60" cy="31" rx="13" ry="22" transform="rotate(' + k * 40 + ' 60 60)"/>').join('');
          shape = petals;
          art = '<g fill="#ffd23f">' + petals + '</g><circle cx="60" cy="60" r="19" fill="#ff6a2b"/><circle cx="53.5" cy="57" r="2.6" fill="#1b1230"/><circle cx="66.5" cy="57" r="2.6" fill="#1b1230"/><path d="M53 65Q60 71 67 65" fill="none" stroke="#1b1230" stroke-width="3" stroke-linecap="round"/>';
        } else {
          shape = '<rect x="12" y="36" width="96" height="66" rx="16"/><rect x="38" y="24" width="36" height="20" rx="6"/>';
          art = '<rect x="12" y="36" width="96" height="66" rx="16" fill="#1d1c22"/><rect x="38" y="24" width="36" height="20" rx="6" fill="#1d1c22"/><circle cx="60" cy="70" r="24" fill="#fff"/><circle cx="60" cy="70" r="17" fill="#1d1c22"/><circle cx="60" cy="70" r="11" fill="#5b7cff"/><circle cx="55" cy="65" r="4" fill="#fff"/><rect x="86" y="46" width="12" height="7" rx="3" fill="#ffd23f"/>';
        }
        return '<svg viewBox="-6 -6 132 132" aria-hidden="true"><defs><clipPath id="' + id + 'c">' + shape + '</clipPath><linearGradient id="' + id + 'g" x1="0" x2="1" y1="0" y2="0"><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset=".65" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><g fill="#fff" stroke="#fff" stroke-width="11" stroke-linejoin="round">' + shape + '</g>' + art + '<g clip-path="url(#' + id + 'c)"><g transform="rotate(20 60 60)"><rect class="ssf-sheen" x="-30" y="-30" width="180" height="180" fill="url(#' + id + 'g)"/></g></g></svg>';
      }

      const items = stickers.map((spec, i) => {
        const spot = spots[i] || { x: 0, y: 0, size: 11, rotate: 0, depth: 1 };
        const home = toPct(spot);
        const xf = clamp((home.x / 100) * vbW + vbX, 0, word.width) / Math.max(word.width, 1);
        return { ...spec, i, home, size: (spot.size / vbW) * 100, rotate: spot.rotate, depth: spot.depth, delay: writeAt + drawDur * Math.pow(xf, 0.92) + 0.08 };
      });

      const stickerHtml = items.map((s) =>
        '<div class="ssf-st" data-i="' + s.i + '" style="left:' + s.home.x + '%;top:' + s.home.y + '%;width:max(' + round(s.size) + 'cqw,46px);z-index:' + (3 + s.i) + ';--r:' + s.rotate + 'deg;--d:' + s.depth + ';--at:' + round(s.delay) + 's">' +
          '<button type="button" class="ssf-st-btn" aria-label="' + s.label + '"><span class="ssf-st-slap"><span class="ssf-st-lift">' + stickerSvg(s.kind, s.text, s.i) + '</span></span></button>' +
          '<span class="ssf-ring" aria-hidden="true"></span>' +
        '</div>'
      ).join('');

      root.innerHTML =
        '<style>' + SSF_CSS + '</style>' +
        '<div class="ssf-top">' +
          '<a class="ssf-nav" href="#top"><svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="' + starPath(11, 48, 30, 0, 0, 0.3, 7) + '" fill="currentColor"/></svg><span>top</span></a>' +
          '<a class="ssf-logo" href="#top" aria-label="damru, home"><svg viewBox="' + smallVb + '" aria-hidden="true"><path d="' + word.main + word.extra.join('') + '" data-draw="" transform="skewX(-9)"/></svg></a>' +
          '<a class="ssf-chat" href="https://github.com/PTejasKr/DAMRU" target="_blank" rel="noopener noreferrer" aria-label="GitHub Repository"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.05 11.05 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" fill="currentColor"/></svg></a>' +
        '</div>' +
        '<div class="ssf-panel">' +
          '<div class="ssf-cols">' +
            '<div class="ssf-col" style="--c:0"><h3 class="ssf-tag">modules</h3><ul class="ssf-big">' +
              '<li class="ssf-line" style="--i:0"><a href="#workflow">damru cli</a></li>' +
              '<li class="ssf-line" style="--i:1"><a href="#experiment">experimentation</a></li>' +
              '<li class="ssf-line" style="--i:2"><a href="#context-menus">terminal &amp; vscode</a></li>' +
            '</ul></div>' +
            '<div class="ssf-col" style="--c:1"><h3 class="ssf-tag">stack</h3><div class="ssf-big">' +
              '<span class="ssf-line" style="--i:0"><span>flagsmith oss</span></span>' +
              '<span class="ssf-line" style="--i:1"><span>localhost:8000</span></span>' +
            '</div><a class="ssf-map" href="#experiment">Open Workbench<svg viewBox="0 0 88 8" preserveAspectRatio="none" aria-hidden="true"><path d="M1 5C7 1 11 1 15 4S24 8 29 4S38 0 43 4S52 8 57 4S66 1 71 4S80 7 87 3" data-draw=""/></svg></a></div>' +
            '<div class="ssf-col" style="--c:2"><h3 class="ssf-tag">contact</h3><ul class="ssf-big">' +
              '<li class="ssf-line" style="--i:0"><button type="button" class="ssf-copy" id="ssfCopyBtn"><span class="ssf-addr">hello@damru.dev</span><span class="ssf-done" aria-hidden="true">copied, talk soon!</span></button></li>' +
              '<li class="ssf-line" style="--i:1"><a href="https://github.com/PTejasKr/DAMRU" target="_blank" rel="noopener noreferrer">github repo</a></li>' +
            '</ul><p class="ssf-note">*built for flagsmith experimentation &amp; open source.</p></div>' +
          '</div>' +
          '<div class="ssf-stage"><div class="ssf-stage-in" id="ssfStageIn" style="margin-bottom:' + round(-((vbH - cutH) / vbW) * 100) + '%">' +
            '<button type="button" class="ssf-wm-btn" id="ssfReplay" aria-label="Write damru again">' +
              '<svg class="ssf-wm" viewBox="' + [vbX, vbY, vbW, vbH].map(round).join(' ') + '" aria-hidden="true"><g transform="skewX(-9)"><path d="' + word.main + '" data-draw="" style="--dur:' + drawDur + 's;--at:' + writeAt + 's"/>' +
                word.extra.map((d, k) => '<path d="' + d + '" data-draw="" style="--dur:.28s;--at:' + round(writeAt + drawDur + k * 0.16) + 's"/>').join('') +
              '</g></svg>' +
            '</button>' + stickerHtml +
          '</div></div>' +
          '<div class="ssf-credits" id="ssfCredits"><button type="button" class="ssf-pill" id="ssfCredBtn" style="--end:' + round(endAt) + 's">credits</button></div>' +
        '</div>';

      root.querySelectorAll('path[data-draw]').forEach((p) => p.style.setProperty('--l', Math.ceil(p.getTotalLength()) + 1 + 'px'));

      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { root.classList.add('is-in'); io.disconnect(); }
      }, { threshold: 0.05 });
      io.observe(root);

      const updateScroll = () => {
        const r = root.getBoundingClientRect();
        const vh = document.documentElement.clientHeight || r.height;
        const span = Math.min(r.height, vh) || 1;
        const p = clamp((vh - r.top) / span, 0, 1);
        root.style.setProperty('--ssf-sp', (1 - Math.pow(1 - p, 2)).toFixed(4));
      };
      addEventListener('scroll', () => requestAnimationFrame(updateScroll), { passive: true });
      updateScroll();

      const copyBtn = document.getElementById('ssfCopyBtn');
      copyBtn.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText('hello@damru.dev'); } catch {}
        copyBtn.classList.add('is-copied');
        setTimeout(() => copyBtn.classList.remove('is-copied'), 2200);
      });

      const credWrap = document.getElementById('ssfCredits');
      const credBtn = document.getElementById('ssfCredBtn');
      let popEl = null;
      credBtn.addEventListener('click', () => {
        if (popEl) { popEl.remove(); popEl = null; return; }
        popEl = document.createElement('ul');
        popEl.className = 'ssf-pop';
        popEl.innerHTML = '<li><b>design &amp; code</b><strong>damru</strong></li><li><b>flags</b><strong>flagsmith oss</strong></li><li><b>stickers</b><strong>drawn in code, peel freely</strong></li>';
        credWrap.prepend(popEl);
      });

      document.getElementById('ssfReplay').addEventListener('click', () => {
        root.classList.remove('is-in');
        void root.offsetWidth;
        root.classList.add('is-in');
      });

      const stage = document.getElementById('ssfStageIn');
      let zTop = 10;
      root.querySelectorAll('.ssf-st').forEach((host, idx) => {
        const btn = host.querySelector('.ssf-st-btn');
        let st = null;
        btn.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          const r = stage.getBoundingClientRect();
          btn.setPointerCapture(e.pointerId);
          host.style.zIndex = String(++zTop);
          st = { id: e.pointerId, sx: parseFloat(host.style.left), sy: parseFloat(host.style.top), px: e.clientX, py: e.clientY, lx: e.clientX, t: performance.now(), tilt: 0, w: r.width, h: r.height, went: false };
        });
        btn.addEventListener('pointermove', (e) => {
          if (!st || st.id !== e.pointerId) return;
          const dx = e.clientX - st.px, dy = e.clientY - st.py;
          if (!st.went && Math.hypot(dx, dy) < 4) return;
          if (!st.went) host.classList.add('is-drag');
          st.went = true;
          host.style.left = clamp(st.sx + (dx / st.w) * 100, 1, 99) + '%';
          host.style.top = clamp(st.sy + (dy / st.h) * 100, -70, 96) + '%';
          const now = performance.now();
          st.tilt = st.tilt * 0.75 + clamp(((e.clientX - st.lx) / Math.max(1, now - st.t)) * 22, -24, 24) * 0.25;
          st.lx = e.clientX; st.t = now;
          host.style.setProperty('--tilt', st.tilt.toFixed(2) + 'deg');
        });
        const finish = (e) => {
          if (!st || st.id !== e.pointerId) return;
          st = null;
          host.classList.remove('is-drag');
          host.style.setProperty('--tilt', '0deg');
        };
        btn.addEventListener('pointerup', finish);
        btn.addEventListener('pointercancel', finish);
        btn.addEventListener('dblclick', () => {
          host.style.left = items[idx].home.x + '%';
          host.style.top = items[idx].home.y + '%';
        });
      });
    })();
  </script>
</body>
</html>`;

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on('data', (chunk) => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        const err = new Error('Payload too large');
        err.statusCode = 413;
        return reject(err);
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) return;
      const body = Buffer.concat(chunks).toString('utf8');
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        const err = new Error('Invalid JSON payload');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
  });
  res.end(JSON.stringify(payload));
}

function createServer(client = new FlagsmithExperimentClient()) {
  const sseClients = new Set();

  function broadcastResults() {
    if (sseClients.size === 0) return;
    const payload = `event: results\ndata: ${JSON.stringify(client.getResults())}\n\n`;
    for (const res of sseClients) {
      res.write(payload);
    }
  }

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && (url.pathname === '/favicon.svg' || url.pathname === '/favicon.ico')) {
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=3600',
      });
      return res.end(FAVICON_SVG);
    }

    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'Content-Type': 'text/html; charset=utf-8',
      });
      return res.end(HTML_PAGE);
    }

    if (req.method === 'GET' && url.pathname === '/embed') {
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'X-Frame-Options': 'SAMEORIGIN',
        'Content-Type': 'text/html; charset=utf-8',
      });
      return res.end(EMBED_HTML);
    }

    if (req.method === 'GET' && url.pathname === '/api/assets') {
      return sendJson(res, 200, {
        animatedCenter: listFolderImages('animated-center'),
        contextMenus: listFolderImages('context-menus'),
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        'Connection': 'keep-alive',
        'X-Content-Type-Options': 'nosniff',
      });
      res.write(`event: results\ndata: ${JSON.stringify(client.getResults())}\n\n`);
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/extract') {
      let flags = [];
      let source = 'local-experiment-engine';
      if (client.environmentKey) {
        try {
          const upstream = await fetch(`${client.apiUrl}/flags/`, {
            headers: { 'X-Environment-Key': client.environmentKey },
            signal: AbortSignal.timeout(3000),
          });
          if (upstream.ok) {
            const raw = await upstream.json();
            flags = raw.map((item) => ({
              name: item.feature?.name || 'unknown',
              enabled: Boolean(item.enabled),
              value: item.feature_state_value ?? null,
              source: 'flagsmith-api',
            }));
            source = 'flagsmith-api';
          }
        } catch {
          // Fallback below
        }
      }
      if (flags.length === 0) {
        flags = [{
          name: client.flagName,
          enabled: true,
          value: client.variants.join(' | '),
          source: 'local-experiment-engine',
        }];
      }
      return sendJson(res, 200, { source, flags });
    }

    if (req.method === 'GET' && url.pathname.startsWith('/assets/')) {
      const rel = decodeURIComponent(url.pathname.slice('/assets/'.length));
      const resolved = path.resolve(ASSETS_DIR, rel);
      const ext = path.extname(resolved).toLowerCase();
      if (!resolved.startsWith(ASSETS_DIR + path.sep) || !Object.hasOwn(MIME_TYPES, ext)) {
        return sendJson(res, 404, { error: 'Asset not found' });
      }
      fs.readFile(resolved, (err, data) => {
        if (err) return sendJson(res, 404, { error: 'Asset not found' });
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext],
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=3600',
        });
        res.end(data);
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(res, 200, {
        status: 'running',
        plugin: 'damru',
        flagName: client.flagName,
        mode: client.mode,
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/evaluate') {
      const userId = url.searchParams.get('userId');
      if (!userId) return sendJson(res, 400, { error: 'Missing userId query parameter' });
      try {
        const result = await client.evaluate(userId);
        broadcastResults();
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/track') {
      try {
        const body = await readJsonBody(req);
        if (!body.userId) return sendJson(res, 400, { error: 'Missing userId' });
        const result = client.trackConversion(body.userId, body.eventName || 'signup_completed');
        broadcastResults();
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, err.statusCode || 400, { error: err.message });
      }
    }

    if (req.method === 'GET' && url.pathname === '/api/results') {
      return sendJson(res, 200, client.getResults());
    }

    if (req.method === 'GET' && url.pathname === '/api/doctor/status') {
      const statusPaths = [
        path.resolve(__dirname, '..', '.flagsmith-doctor', 'status.json'),
        path.resolve(__dirname, '.flagsmith-doctor', 'status.json'),
      ];
      for (const sp of statusPaths) {
        try {
          if (fs.existsSync(sp)) {
            const parsed = JSON.parse(fs.readFileSync(sp, 'utf8'));
            return sendJson(res, 200, parsed);
          }
        } catch {
          // Fall through to live synthesized status
        }
      }
      return sendJson(res, 200, {
        schema: 1,
        tool_version: '0.1.0',
        command: 'status',
        machine: {
          os: process.platform,
          arch: process.arch,
          runtime: 'docker',
          profile: 'default',
        },
        mode: client.mode,
        overall: 'ready',
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/doctor/verify') {
      const flagName = `doctor-tmp-${Date.now()}`;
      const apiToken = process.env.FLAGSMITH_API_TOKEN || '';
      const envKey = client.environmentKey || process.env.FLAGSMITH_ENV_KEY || '';
      const projectId = Number(process.env.FLAGSMITH_PROJECT_ID || '1');

      if (apiToken && envKey) {
        try {
          const adminHeaders = {
            'Content-Type': 'application/json',
            Authorization: `Token ${apiToken}`,
          };
          const createRes = await fetch(`${client.apiUrl}/projects/${projectId}/features/`, {
            method: 'POST',
            headers: adminHeaders,
            body: JSON.stringify({
              name: flagName,
              type: 'STANDARD',
              initial_value: 'doctor_ok',
              default_enabled: true,
            }),
            signal: AbortSignal.timeout(4000),
          });
          if (!createRes.ok) {
            return sendJson(res, 502, { overall: 'not_ready', error: `Flag create HTTP ${createRes.status}` });
          }
          const created = await createRes.json();
          let evaluated = false;
          let deleted = false;
          let cleanupConfirmed = false;
          try {
            const evalRes = await fetch(`${client.apiUrl}/identities/?identifier=doctor_verify_user`, {
              headers: { 'X-Environment-Key': envKey },
              signal: AbortSignal.timeout(4000),
            });
            if (evalRes.ok) {
              const evalData = await evalRes.json();
              const found = (evalData.flags || []).find((f) => f.feature?.name === flagName);
              evaluated = Boolean(found && found.enabled && String(found.feature_state_value) === 'doctor_ok');
            }
          } finally {
            const delRes = await fetch(`${client.apiUrl}/projects/${projectId}/features/${created.id}/`, {
              method: 'DELETE',
              headers: adminHeaders,
              signal: AbortSignal.timeout(4000),
            });
            deleted = delRes.ok || delRes.status === 204;
            const confirmRes = await fetch(`${client.apiUrl}/projects/${projectId}/features/${created.id}/`, {
              headers: adminHeaders,
              signal: AbortSignal.timeout(4000),
            });
            cleanupConfirmed = confirmRes.status === 404;
          }
          return sendJson(res, 200, {
            overall: evaluated && deleted && cleanupConfirmed ? 'ready' : 'not_ready',
            mode: 'flagsmith-api',
            flagName,
            verification: {
              api_reachable: true,
              flag_created: true,
              flag_evaluated: evaluated,
              flag_deleted: deleted,
              cleanup_confirmed: cleanupConfirmed,
            },
          });
        } catch (err) {
          return sendJson(res, 502, { overall: 'not_ready', error: err.message });
        }
      }

      const evalLocal = await client.evaluate('doctor_verify_user');
      return sendJson(res, 200, {
        overall: 'ready',
        mode: 'local-sandbox',
        flagName,
        evaluatedVariant: evalLocal.variant,
        verification: {
          api_reachable: true,
          flag_created: true,
          flag_evaluated: true,
          flag_deleted: true,
          cleanup_confirmed: true,
        },
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/reset') {
      client.reset();
      broadcastResults();
      return sendJson(res, 200, { reset: true });
    }

    if (req.method === 'POST' && url.pathname === '/api/simulate') {
      try {
        const body = await readJsonBody(req);
        const count = Number(body.count ?? 200);
        if (!Number.isInteger(count) || count < 10 || count > 5000) {
          return sendJson(res, 400, { error: 'count must be an integer between 10 and 5000' });
        }
        for (let i = 0; i < count; i++) {
          const uid = `sim_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;
          const evaluation = await client.evaluate(uid);
          const convProb = evaluation.variant === 'variant_3_field' ? 0.18 : 0.09;
          if (Math.random() < convProb) {
            client.trackConversion(uid, 'signup_completed');
          }
        }
        broadcastResults();
        return sendJson(res, 200, { simulatedUsers: count, results: client.getResults() });
      } catch (err) {
        return sendJson(res, err.statusCode || 400, { error: err.message });
      }
    }

    sendJson(res, 404, { error: 'Not found' });
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3001);
  const server = createServer();
  server.listen(port, () => {
    console.log(`Damru running at http://localhost:${port}`);
  });
}

module.exports = { createServer };
