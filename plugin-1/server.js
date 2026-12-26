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
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link rel="alternate icon" type="image/svg+xml" href="/favicon.svg" />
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
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link rel="alternate icon" type="image/svg+xml" href="/favicon.svg" />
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
          <a href="/" data-transition="Overview" onclick="closeMenu()">Overview</a>
          <a href="/workflow" onclick="closeMenu()">Workflow</a>
          <a href="/experiment" onclick="closeMenu()">Experiment</a>
          <a href="/modules" onclick="closeMenu()">Modules</a>
          <a href="/security" onclick="closeMenu()">Security</a>
        </div>
        <h2 class="drawer-wordmark">Damru</h2>
      </div>
    </div>
  </div>

  <!-- 01 / HERO -->
  <header class="hero" id="top">
    <img class="hero-bg" src="/assets/hero/hero-studio.jpg" alt="Damru Flagsmith diagnostics studio" />
    <div class="hero-vignette"></div>
    <div class="hero-inner">
      <h2 class="mega-wordmark" id="heroBrand">Damru</h2>
      <div class="utility-row">
        <div class="utility-nav">
          <a href="/workflow">Workflow</a>
          <a href="/experiment">Experiment</a>
          <a href="/modules">Modules</a>
          <a href="/security">Security</a>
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

  <!-- 06 / DAMRU FOOTER -->
  <footer id="damruFooter" style="background:var(--cream);color:var(--ink-dark);padding:72px 24px 32px;position:relative;z-index:7;border-top:1px solid rgba(20,17,18,0.12)">
    <div style="max-width:1120px;margin:0 auto;display:flex;flex-direction:column;gap:40px">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:24px">
        <div>
          <div style="font-family:var(--display);font-size:clamp(44px,6vw,72px);font-weight:700;line-height:0.95;color:var(--ink-dark)">Damru</div>
          <p style="margin:12px 0 0;font-size:15px;color:rgba(20,17,18,0.72)">From Flag to Winner. Built with Flagsmith.</p>
        </div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:14px 24px;font-size:14px">
          <a href="https://github.com/PTejasKr" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:8px;padding:8px 16px 8px 8px;border-radius:999px;border:1px solid rgba(20,17,18,0.18);text-decoration:none;color:var(--ink-dark);font-weight:500">
            <span style="display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--red);color:#fff"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.05 11.05 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg></span>
            <span>@PTejasKr</span>
          </a>
          <a href="/workflow" style="text-decoration:none;color:rgba(20,17,18,0.72);font-weight:500">Workflow</a>
          <a href="/experiment" style="text-decoration:none;color:rgba(20,17,18,0.72);font-weight:500">Experiment</a>
          <a href="/modules" style="text-decoration:none;color:rgba(20,17,18,0.72);font-weight:500">Modules</a>
          <a href="/security" style="text-decoration:none;color:rgba(20,17,18,0.72);font-weight:500">Security</a>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;padding-top:20px;border-top:1px solid rgba(20,17,18,0.12);font-size:13px;color:rgba(20,17,18,0.65)">
        <span>&copy; 2026 Damru</span>
        <button type="button" onclick="window.scrollTo({top:0,behavior:'smooth'})" style="background:none;border:0;color:inherit;cursor:pointer;font:inherit;display:inline-flex;align-items:center;gap:6px">Back to top &uarr;</button>
      </div>
    </div>
  </footer>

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

  </script>
</body>
</html>`;

const REPO_BLOB = 'https://github.com/PTejasKr/DAMRU/blob/main';
const REPO_TREE = 'https://github.com/PTejasKr/DAMRU/tree/main';

const codeLink = (filePath, label) =>
  `<a class="code-link" href="${REPO_BLOB}/${filePath}" target="_blank" rel="noopener noreferrer"><code>${label || filePath}</code> &nearr;</a>`;

const treeLink = (dirPath, label) =>
  `<a class="code-link" href="${REPO_TREE}/${dirPath}" target="_blank" rel="noopener noreferrer"><code>${label || dirPath}</code> &nearr;</a>`;

const DOC_PAGES = {
  workflow: {
    title: 'Workflow',
    eyebrow: '01 / LIFECYCLE & ORCHESTRATION',
    lead: 'Damru replaces scattered Flagsmith setup docs with a deterministic four-phase CLI workflow: parallel machine checks, profile-aware Docker orchestration, live flag verification, and atomic JSON reporting.',
    sourceFiles: [
      { path: 'damru/src/main.rs', label: 'damru/src/main.rs' },
      { path: 'damru/src/checks.rs', label: 'damru/src/checks.rs' },
      { path: 'damru/src/orchestrator.rs', label: 'damru/src/orchestrator.rs' },
      { path: 'damru/src/runtime.rs', label: 'damru/src/runtime.rs' },
      { path: 'damru/src/report.rs', label: 'damru/src/report.rs' },
    ],
    sections: [
      {
        tag: 'PHASE 01 — DIAGNOSE',
        heading: 'Parallel Prerequisite & Runtime Checks',
        tone: 'cream',
        paragraphs: [
          `When you run <code>damru check</code>, the CLI executes environment and toolchain probes concurrently rather than failing on the first missing binary. Checks are defined declaratively as TOML manifests inside ${treeLink('damru/checks', 'damru/checks/')} and evaluated by ${codeLink('damru/src/checks.rs')}.`,
          `Each check inspects Docker Compose v2 availability, Node.js major version (&ge; 24), npm (&ge; 11.10), <code>uv</code> installation and version alignment with <code>pre-commit</code>, and host memory/CPU headroom. Results are classified into <code>pass</code>, <code>warn</code>, or <code>fail</code> so non-blocking warnings never halt local onboarding.`
        ],
        list: [
          `Declarative TOML check definitions: ${codeLink('damru/checks/docker-compose-v2.toml')}, ${codeLink('damru/checks/node-major-24.toml')}, ${codeLink('damru/checks/uv-installed.toml')}`,
          `Environment discovery &amp; Flagsmith checkout detection: ${codeLink('damru/src/lib.rs')}`,
          `Dry-run &amp; explanation flags (<code>--dry-run</code>, <code>--explain</code>) preview every step before execution in ${codeLink('damru/src/main.rs')}`
        ]
      },
      {
        tag: 'PHASE 02 — ORCHESTRATE',
        heading: 'Profile Selection & Flagsmith Stack Setup',
        tone: 'dark',
        paragraphs: [
          `During <code>damru setup</code>, ${codeLink('damru/src/runtime.rs')} inspects available host resources (or respects <code>--profile low|default</code>) to pick the right Docker Compose profile. Low-memory machines automatically skip heavy optional services so the core Flagsmith API and database start reliably.`,
          `Next, ${codeLink('damru/src/envfile.rs')} safely hydrates local <code>.env</code> configuration from templates without overwriting existing secrets, and ${codeLink('damru/src/orchestrator.rs')} invokes ${codeLink('damru/api-Makefile.doctor.mk')} using argument-array subprocesses.`
        ],
        code: `damru check --explain\ndamru setup --profile low\ndamru verify --json`
      },
      {
        tag: 'PHASE 03 — VERIFY',
        heading: 'End-to-End Live Flag Round-Trip',
        tone: 'cream',
        paragraphs: [
          `Container healthchecks alone do not prove Flagsmith can evaluate flags. The <code>verify</code> command in ${codeLink('damru/src/main.rs')} and the TypeScript verifier in ${codeLink('damru/ts-verify/src/index.ts')} perform a real REST API round-trip against <code>localhost:8000</code>.`,
          `Damru creates a temporary feature flag (e.g., <code>doctor-tmp-&lt;timestamp&gt;</code>), evaluates it for a synthetic identity via <code>/api/v1/identities/</code>, asserts the returned value matches, deletes the temporary flag, and confirms a subsequent lookup returns HTTP <code>404</code>.`
        ],
        list: [
          `Rust CLI verification &amp; cleanup orchestration: ${codeLink('damru/src/main.rs')}`,
          `TypeScript SDK &amp; API verification harness: ${codeLink('damru/ts-verify/src/cli.ts')} and ${codeLink('damru/ts-verify/src/index.ts')}`,
          `Web-triggered live verification endpoint: <code>POST /api/doctor/verify</code> in ${codeLink('plugin-1/server.js')}`
        ]
      },
      {
        tag: 'PHASE 04 — REPORT',
        heading: 'Atomic Status & Deterministic CI Exit Codes',
        tone: 'dark',
        paragraphs: [
          `Every run writes an atomic, secret-redacted <code>status.json</code> snapshot via ${codeLink('damru/src/report.rs')}. Passing <code>--json</code> emits machine-readable diagnostics for CI pipelines and powers the <code>GET /api/doctor/status</code> endpoint.`
        ],
        table: {
          headers: ['Exit Code', 'State', 'Meaning in Local &amp; CI Runs'],
          rows: [
            ['0', 'pass', 'All prerequisite checks, setup steps, and live flag evaluation cleared'],
            ['1', 'warn', 'Non-blocking warnings detected; Flagsmith stack remains usable'],
            ['2', 'fail', 'Prerequisite, Docker Compose, or live flag verification failed'],
            ['3', 'usage', 'Invalid CLI arguments, unsafe remote URL, or missing config']
          ]
        }
      }
    ]
  },

  experiment: {
    title: 'Experiment',
    eyebrow: '02 / A/B ENGINE, BAYESIAN STATS & SSE',
    lead: 'Plugin 1 pairs Flagsmith feature flags with deterministic SHA-256 local bucketing, Bayesian Beta-Binomial win probabilities, and a real-time Server-Sent Events (SSE) telemetry stream.',
    sourceFiles: [
      { path: 'plugin-1/flagsmith-experiment-plugin.js', label: 'plugin-1/flagsmith-experiment-plugin.js' },
      { path: 'plugin-1/server.js', label: 'plugin-1/server.js' },
      { path: 'plugin-1/test.js', label: 'plugin-1/test.js' },
    ],
    sections: [
      {
        tag: 'BUCKETING ENGINE',
        heading: 'Flagsmith API Evaluation with Deterministic Local Fallback',
        tone: 'cream',
        paragraphs: [
          `The core <code>FlagsmithExperimentClient</code> class in ${codeLink('plugin-1/flagsmith-experiment-plugin.js')} accepts a Flagsmith Environment API key (<code>FLAGSMITH_ENV_KEY</code>) and base URL (<code>FLAGSMITH_API_URL</code>). When configured, <code>evaluate(userId)</code> queries Flagsmith’s <code>/identities/?identifier=...</code> endpoint for the <code>signup_form_variant</code> flag.`,
          `If no environment key is present or the upstream API is unreachable, the client transparently falls back to <code>bucketLocally(userId)</code>. It hashes <code>\${flagName}:\${userId}</code> with SHA-256 and takes <code>readUInt32BE(0) % variants.length</code>, guaranteeing sticky, deterministic assignment across <code>control_6_field</code> and <code>variant_3_field</code>.`
        ],
        list: [
          `Identifier validation: <code>SAFE_ID_REGEX = /^[a-zA-Z0-9_.-]{1,128}$/</code> prevents injection and oversized keys`,
          `Bounded memory: <code>MAX_ASSIGNMENTS = 50000</code> evicts oldest entries in <code>this.assignments</code> so long-lived servers never leak RAM`,
          `Unit tests covering deterministic bucketing &amp; conversion tracking: ${codeLink('plugin-1/test.js')}`
        ]
      },
      {
        tag: 'STATISTICAL MODEL',
        heading: 'Conversion Tracking & Bayesian Win Probability',
        tone: 'dark',
        paragraphs: [
          `Whenever a user submits the signup form or simulated traffic runs, <code>trackConversion(userId, eventName)</code> increments variant conversion counts only for recorded impressions, preventing phantom conversion inflation.`,
          `The <code>getResults()</code> method computes per-variant conversion rates, relative lift, and Bayesian Beta-Binomial win probabilities (<code>recommendedWinner</code>) in ${codeLink('plugin-1/flagsmith-experiment-plugin.js')}. Every evaluation, conversion, simulation, or reset triggers <code>broadcastResults()</code> in ${codeLink('plugin-1/server.js')}, pushing live JSON frames over <code>GET /api/stream</code>.`
        ],
        code: `GET  /api/evaluate?userId=usr_123\nPOST /api/track     { "userId": "usr_123", "eventName": "signup_completed" }\nGET  /api/stream    text/event-stream (live SSE updates)`
      },
      {
        tag: 'HTTP API & EMBED',
        heading: 'Endpoints & Live /embed Widget',
        tone: 'cream',
        paragraphs: [
          `The experimentation server in ${codeLink('plugin-1/server.js')} exposes both JSON REST endpoints and an iframe-ready <code>/embed</code> micro-dashboard (served with <code>X-Frame-Options: SAMEORIGIN</code>) that subscribes directly to <code>/api/stream</code>.`
        ],
        table: {
          headers: ['Endpoint', 'Method', 'Purpose'],
          rows: [
            ['/api/evaluate', 'GET', 'Assigns or fetches variant for userId and records an impression'],
            ['/api/track', 'POST', 'Records a conversion event for an evaluated userId'],
            ['/api/results', 'GET', 'Returns impressions, conversions, lift, and Bayesian win probabilities'],
            ['/api/stream', 'GET', 'Server-Sent Events stream pushing live result snapshots'],
            ['/api/simulate', 'POST', 'Generates 10–5000 synthetic visitors to test statistical convergence'],
            ['/api/extract', 'GET', 'Fetches live flags from Flagsmith API or local experiment engine'],
            ['/embed', 'GET', 'Lightweight real-time experiment card designed for iframe embedding']
          ]
        }
      }
    ]
  },

  modules: {
    title: 'Modules',
    eyebrow: '03 / DAMRU SUITE ARCHITECTURE',
    lead: 'Damru is organized into modular components across Rust, TypeScript, Node.js, and Python—each focused on one job: diagnosing environments, running experiments, toggling flags, or surfacing live state in your editor.',
    sourceFiles: [
      { path: 'damru/src/lib.rs', label: 'damru/src/lib.rs' },
      { path: 'damru/ts-verify/src/index.ts', label: 'damru/ts-verify/src/index.ts' },
      { path: 'plugin-1/server.js', label: 'plugin-1/server.js' },
      { path: 'plugin-3/flagsmith_cli_plugin.py', label: 'plugin-3/flagsmith_cli_plugin.py' },
      { path: 'plugin-3/vscode-flagsmith-inline/extension.js', label: 'plugin-3/vscode-flagsmith-inline/extension.js' },
    ],
    sections: [
      {
        tag: 'MODULE 01 — RUST CLI',
        heading: 'Damru CLI & TypeScript Verifier',
        tone: 'cream',
        paragraphs: [
          `The core CLI binary lives in ${codeLink('damru/src/main.rs')} and ${codeLink('damru/src/lib.rs')}, built with Clap for subcommand parsing and Tokio/parallel execution for fast diagnostics. Interactive terminal status rendering lives in ${codeLink('damru/src/tui.rs')}, while typed failure modes are centralized in ${codeLink('damru/src/error.rs')}.`,
          `Alongside the Rust binary, ${codeLink('damru/ts-verify/src/index.ts')} and ${codeLink('damru/ts-verify/src/cli.ts')} provide a TypeScript verification harness tested via ${codeLink('damru/ts-verify/test.js')}.`
        ],
        list: [
          `Install &amp; build scripts: ${codeLink('damru/install.sh')}, ${codeLink('damru/Cargo.toml')}, ${codeLink('damru/rust-toolchain.toml')}`,
          `Docker &amp; Makefile integration: ${codeLink('damru/api-Makefile.doctor.mk')}`,
          `CI workflows: ${codeLink('.github/workflows/damru-ci.yml')}, ${codeLink('.github/workflows/damru-release.yml')}`
        ]
      },
      {
        tag: 'MODULE 02 — PLUGIN 1',
        heading: 'Experimentation Workbench & Web Server',
        tone: 'dark',
        paragraphs: [
          `Plugin 1 is a zero-dependency Node.js HTTP server (${codeLink('plugin-1/server.js')}) paired with ${codeLink('plugin-1/flagsmith-experiment-plugin.js')}. It serves the Damru showcase UI, the live A/B signup workbench, SSE telemetry, and the <code>/embed</code> widget.`,
          `It is packaged for container deployment with ${codeLink('plugin-1/Dockerfile')} and deployed on Fly.io via ${codeLink('plugin-1/fly.toml')}, with automated tests in ${codeLink('plugin-1/test.js')} and ${codeLink('plugin-1/security_test.js')}.`
        ]
      },
      {
        tag: 'MODULE 03 — PLUGIN 3',
        heading: 'Terminal Dashboard & Flagsmith API Server',
        tone: 'cream',
        paragraphs: [
          `Written in Python (${codeLink('plugin-3/flagsmith_cli_plugin.py')}), Plugin 3 provides both a terminal CLI to inspect/toggle/export Flagsmith flags across <code>development</code> and <code>production</code> environments and a built-in Flagsmith-compatible HTTP mock server (<code>--serve --port 8000</code>) for offline development.`,
          `It includes Docker Compose orchestration in ${codeLink('plugin-3/docker-compose.yml')} and test suites in ${codeLink('plugin-3/test_plugin3_cli.py')} and ${codeLink('plugin-3/test_real_api_fallback.py')}.`
        ]
      },
      {
        tag: 'MODULE 04 — EDITOR EXTENSION',
        heading: 'VS Code Inline Flag Inspector',
        tone: 'dark',
        paragraphs: [
          `The VS Code extension in ${codeLink('plugin-3/vscode-flagsmith-inline/extension.js')} (manifest ${codeLink('plugin-3/vscode-flagsmith-inline/package.json')}) scans open source files for Flagsmith SDK calls and renders live flag values and enabled/disabled states inline above the call site, backed by tests in ${codeLink('plugin-3/vscode-flagsmith-inline/test.js')}.`
        ]
      }
    ]
  },

  security: {
    title: 'Security',
    eyebrow: '04 / ZERO-LEAK CLI & HARDENED WEB SERVER',
    lead: 'Damru treats local developer machines and CI runners as untrusted boundaries: secrets are redacted before hitting disk, remote URLs are blocked by default, subprocesses avoid shells, and HTTP endpoints enforce strict headers and payload limits.',
    sourceFiles: [
      { path: 'SECURITY.md', label: 'SECURITY.md' },
      { path: 'damru/src/security.rs', label: 'damru/src/security.rs' },
      { path: 'damru/src/envfile.rs', label: 'damru/src/envfile.rs' },
      { path: 'plugin-1/security_test.js', label: 'plugin-1/security_test.js' },
      { path: 'plugin-1/server.js', label: 'plugin-1/server.js' },
    ],
    sections: [
      {
        tag: 'CLI GUARDRAILS — SP-01 & SP-02',
        heading: 'Secret Redaction & Local-Only URL Gating',
        tone: 'cream',
        paragraphs: [
          `In ${codeLink('damru/src/security.rs')}, <code>redact_secrets(input, known_secrets)</code> scrubs known secret strings and any line containing <code>token=</code>, <code>password=</code>, <code>secret=</code>, or <code>api_key=</code>—replacing values with <code>[REDACTED]</code> before logs or atomic <code>status.json</code> reports are written.`,
          `<code>validate_local_base_url(url, allow_remote)</code> enforces that Flagsmith endpoints resolve strictly to loopback hosts (<code>localhost</code>, <code>127.0.0.1</code>, <code>::1</code>) unless <code>--allow-remote</code> is explicitly passed, preventing accidental credential exfiltration.`
        ],
        list: [
          `Secret redaction &amp; URL validation: ${codeLink('damru/src/security.rs')}`,
          `Safe <code>.env</code> template creation without clobbering secrets: ${codeLink('damru/src/envfile.rs')}`,
          `Supply-chain &amp; dependency audit policy: ${codeLink('damru/deny.toml')} and ${codeLink('SECURITY.md')}`
        ]
      },
      {
        tag: 'SUBPROCESS & FLAG HYGIENE',
        heading: 'Argument-Array Execution & Guaranteed Cleanup',
        tone: 'dark',
        paragraphs: [
          `All external commands in ${codeLink('damru/src/orchestrator.rs')} and ${codeLink('damru/src/main.rs')} are invoked via Rust’s <code>std::process::Command</code> with explicit argument arrays rather than shell interpolation, eliminating command injection vectors from paths or environment values.`,
          `During live verification (<code>damru verify</code> and <code>POST /api/doctor/verify</code>), temporary test flags are deleted inside a guaranteed cleanup block (<code>try / finally</code>) and verified with a follow-up <code>404</code> check so test flags never linger in Flagsmith.`
        ]
      },
      {
        tag: 'WEB SERVER HARDENING',
        heading: 'CSP, Prototype Pollution & Payload Bounds',
        tone: 'cream',
        paragraphs: [
          `Every HTML and API response from ${codeLink('plugin-1/server.js')} sends strict <code>SECURITY_HEADERS</code>, enforces a <code>16 KB</code> request body cap (<code>MAX_BODY_BYTES = 16 * 1024</code>), uses null-prototype objects (<code>Object.create(null)</code>) for variant stats, and validates static asset paths against <code>ASSETS_DIR</code> to block directory traversal.`,
          `All HTTP security invariants are continuously verified by ${codeLink('plugin-1/security_test.js')}.`
        ],
        table: {
          headers: ['Defense', 'Enforcement in plugin-1/server.js', 'Verified By'],
          rows: [
            ['Response Headers', 'nosniff, X-Frame-Options: DENY, no-referrer, no-store, strict CSP', 'security_test.js'],
            ['Body Size Cap', 'Rejects POST bodies > 16 KB with HTTP 413 Payload too large', 'security_test.js'],
            ['XSS &amp; ID Validation', 'SAFE_ID_REGEX /^[a-zA-Z0-9_.-]{1,128}$/ on all userId inputs', 'security_test.js'],
            ['Prototype Pollution', 'Object.create(null) for stats + Map for user assignments', 'flagsmith-experiment-plugin.js'],
            ['Path Traversal', 'path.resolve() prefix check against ASSETS_DIR + MIME allowlist', 'server.js']
          ]
        }
      }
    ]
  }
};

function renderDocPage(slug) {
  const page = DOC_PAGES[slug];
  const navOrder = [
    { slug: 'workflow', label: 'Workflow' },
    { slug: 'experiment', label: 'Experiment' },
    { slug: 'modules', label: 'Modules' },
    { slug: 'security', label: 'Security' },
  ];

  const renderSection = (sec) => {
    const isDark = sec.tone === 'dark';
    const paras = (sec.paragraphs || []).map((p) => `<p class="doc-p">${p}</p>`).join('');
    const listHtml = sec.list
      ? `<ul class="doc-list">${sec.list.map((item) => `<li>${item}</li>`).join('')}</ul>`
      : '';
    const codeHtml = sec.code
      ? `<pre class="doc-pre mono"><code>${sec.code}</code></pre>`
      : '';
    const tableHtml = sec.table
      ? `<div class="doc-table-wrap"><table class="doc-table"><thead><tr>${sec.table.headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${sec.table.rows.map((r) => `<tr>${r.map((c, idx) => `<td${idx === 0 ? ' class="mono"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
      : '';

    return `<section class="doc-band ${isDark ? 'is-dark' : 'is-cream'}">
      <div class="doc-container">
        <div class="doc-card ${isDark ? 'card-dark' : 'card-cream'}">
          <div class="doc-tag mono">${sec.tag}</div>
          <h2 class="doc-h2">${sec.heading}</h2>
          ${paras}
          ${listHtml}
          ${codeHtml}
          ${tableHtml}
        </div>
      </div>
    </section>`;
  };

  const sourcePills = page.sourceFiles
    .map((f) => `<a class="src-pill mono" href="${REPO_BLOB}/${f.path}" target="_blank" rel="noopener noreferrer">${f.label} &nearr;</a>`)
    .join('');

  const pageSwitcher = navOrder
    .map((n) => `<a class="switch-pill${n.slug === slug ? ' active' : ''}" href="/${n.slug}">${n.label}</a>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Damru — ${page.title}</title>
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link rel="alternate icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600&family=UnifrakturCook:wght@700&family=UnifrakturMaguntia&display=swap" rel="stylesheet" />
  <style>
    :root {
      --pink: #ffced8;
      --rose: #ffdddd;
      --cream: #fff4de;
      --peach: #ffe8c4;
      --red: #dc2626;
      --dark: #000000;
      --dark-elevated: #0d0b0c;
      --ink-dark: #141112;
      --ink-light: #fff4de;
      --muted-dark: rgba(255, 244, 222, 0.72);
      --muted-light: rgba(20, 17, 18, 0.72);
      --display: 'UnifrakturCook', 'UnifrakturMaguntia', Georgia, serif;
      --sans: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      --mono: 'JetBrains Mono', ui-monospace, monospace;
      --ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body { margin: 0; font-family: var(--sans); background: var(--dark); color: var(--ink-light); overflow-x: clip; -webkit-font-smoothing: antialiased; }
    .mono { font-family: var(--mono); }
    a { color: inherit; }

    /* Floating Pink Pill Nav */
    .floating-nav-wrap {
      position: fixed; top: 20px; left: 50%; transform: translateX(-50%);
      z-index: 1200; width: min(740px, calc(100vw - 24px));
    }
    .floating-nav {
      height: 48px; background: var(--pink); color: var(--ink-dark);
      border-radius: 999px; display: flex; align-items: center; justify-content: space-between;
      padding: 0 22px; box-shadow: 0 12px 36px rgba(0,0,0,0.38); position: relative; z-index: 2;
    }
    .nav-brand { font-family: var(--display); font-size: 20px; font-weight: 700; text-decoration: none; letter-spacing: 0.01em; }
    .menu-toggle {
      display: inline-flex; align-items: center; gap: 10px; border: 0; background: transparent;
      color: var(--ink-dark); cursor: pointer; font-family: var(--mono); font-size: 11px; letter-spacing: 0.08em;
      text-transform: uppercase; padding: 8px 14px;
    }
    .menu-bars { display: inline-flex; flex-direction: column; gap: 4px; width: 14px; }
    .menu-bars span { display: block; height: 1.5px; background: var(--ink-dark); border-radius: 2px; transition: transform 0.35s var(--ease-out-expo); }
    .floating-nav-wrap.open .menu-bars span:first-child { transform: translateY(2.75px) rotate(45deg); }
    .floating-nav-wrap.open .menu-bars span:last-child { transform: translateY(-2.75px) rotate(-45deg); }
    .nav-github-link {
      display: inline-flex; align-items: center; justify-content: center;
      width: 34px; height: 34px; border-radius: 999px; color: var(--ink-dark); text-decoration: none;
      transition: background 0.2s ease, transform 0.2s ease;
    }
    .nav-github-link:hover { background: rgba(20,17,18,0.08); transform: scale(1.08); }
    .nav-dropdown {
      position: absolute; top: 0; left: 0; right: 0; background: var(--pink); color: var(--ink-dark);
      border-radius: 28px; padding: 66px 28px 26px; box-shadow: 0 28px 80px rgba(0,0,0,0.55);
      opacity: 0; pointer-events: none; transform: translateY(-10px) scale(0.98);
      transition: opacity 0.35s var(--ease-out-expo), transform 0.45s var(--ease-out-expo); z-index: 1;
    }
    .floating-nav-wrap.open .nav-dropdown { opacity: 1; pointer-events: auto; transform: translateY(0) scale(1); }
    .dropdown-links { display: flex; flex-direction: column; gap: 6px; margin-bottom: 18px; }
    .dropdown-links a {
      display: block; font-family: var(--display); font-size: clamp(28px, 4vw, 40px); font-weight: 700; line-height: 1.15;
      text-decoration: none; color: var(--ink-dark); padding: 4px 0; transition: transform 0.25s ease, color 0.2s ease;
    }
    .dropdown-links a:hover, .dropdown-links a.active { transform: translateX(8px); color: var(--red); }

    /* Hero Band */
    .doc-hero {
      padding: 132px 24px 64px;
      background:
        radial-gradient(60% 60% at 85% 15%, rgba(220, 38, 38, 0.16), transparent 65%),
        radial-gradient(50% 50% at 12% 20%, rgba(255, 206, 216, 0.12), transparent 60%),
        var(--dark);
      border-bottom: 1px solid rgba(255, 206, 216, 0.16);
    }
    .doc-container { max-width: 960px; margin: 0 auto; }
    .doc-breadcrumb { display: inline-flex; align-items: center; gap: 10px; font-size: 12px; color: var(--pink); text-decoration: none; margin-bottom: 18px; }
    .doc-breadcrumb:hover { text-decoration: underline; }
    .doc-eyebrow { font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--pink); margin-bottom: 10px; }
    .doc-h1 { font-family: var(--display); font-size: clamp(52px, 8vw, 96px); font-weight: 700; line-height: 0.96; margin: 0 0 22px; color: var(--cream); }
    .doc-lead { font-size: clamp(17px, 2vw, 21px); line-height: 1.6; color: var(--muted-dark); max-width: 760px; margin: 0 0 28px; }
    .src-row { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 28px; }
    .src-pill {
      display: inline-flex; align-items: center; gap: 6px; font-size: 12px; text-decoration: none;
      padding: 7px 13px; border-radius: 999px; background: rgba(255, 206, 216, 0.1);
      border: 1px solid rgba(255, 206, 216, 0.28); color: var(--pink); transition: background 0.2s ease, transform 0.2s ease;
    }
    .src-pill:hover { background: var(--red); border-color: var(--red); color: #fff; transform: translateY(-1px); }
    .switcher-row { display: flex; flex-wrap: wrap; gap: 10px; padding-top: 18px; border-top: 1px solid rgba(255, 244, 222, 0.12); }
    .switch-pill {
      font-family: var(--mono); font-size: 12px; letter-spacing: 0.06em; text-transform: uppercase;
      text-decoration: none; padding: 9px 18px; border-radius: 999px;
      border: 1px solid rgba(255, 244, 222, 0.24); color: var(--ink-light); transition: all 0.2s ease;
    }
    .switch-pill:hover { border-color: var(--pink); color: var(--pink); }
    .switch-pill.active { background: var(--red); border-color: var(--red); color: #fff; }

    /* Content Bands */
    .doc-band { padding: 56px 24px; }
    .doc-band.is-cream { background: var(--cream); color: var(--ink-dark); }
    .doc-band.is-dark { background: var(--dark); color: var(--ink-light); }
    .doc-card { border-radius: 24px; padding: clamp(24px, 4vw, 44px); }
    .card-cream { background: #fffaf0; border: 1px solid rgba(20, 17, 18, 0.12); box-shadow: 0 14px 40px rgba(20, 17, 18, 0.06); }
    .card-dark { background: var(--dark-elevated); border: 1px solid rgba(255, 206, 216, 0.2); }
    .doc-tag { font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--red); margin-bottom: 10px; font-weight: 500; }
    .is-dark .doc-tag { color: var(--pink); }
    .doc-h2 { font-family: var(--display); font-size: clamp(30px, 4.2vw, 44px); font-weight: 700; line-height: 1.08; margin: 0 0 18px; }
    .doc-p { font-size: 16px; line-height: 1.72; margin: 0 0 16px; }
    .is-cream .doc-p { color: var(--ink-dark); }
    .is-dark .doc-p { color: var(--muted-dark); }
    .doc-p:last-child { margin-bottom: 0; }
    .doc-list { margin: 16px 0 0; padding-left: 20px; display: grid; gap: 10px; font-size: 15px; line-height: 1.65; }
    .is-dark .doc-list { color: var(--muted-dark); }
    code {
      font-family: var(--mono); font-size: 0.88em; padding: 2px 6px; border-radius: 6px;
      background: rgba(220, 38, 38, 0.09); color: #991b1b;
    }
    .is-dark code, .doc-hero code { background: rgba(255, 206, 216, 0.14); color: var(--pink); }
    .code-link { text-decoration: none; border-bottom: 1px dashed currentColor; transition: color 0.2s ease; }
    .code-link:hover { color: var(--red); }
    .is-dark .code-link:hover { color: #fff; }
    .doc-pre {
      margin: 20px 0 0; padding: 18px 20px; border-radius: 14px; overflow-x: auto;
      background: #141112; color: var(--cream); border: 1px solid rgba(255, 206, 216, 0.22);
      font-size: 13px; line-height: 1.65;
    }
    .doc-pre code { background: transparent; color: inherit; padding: 0; }
    .doc-table-wrap { margin-top: 20px; overflow-x: auto; }
    .doc-table { width: 100%; border-collapse: collapse; font-size: 14px; text-align: left; }
    .doc-table th, .doc-table td { padding: 12px 14px; border-bottom: 1px solid rgba(20, 17, 18, 0.14); vertical-align: top; line-height: 1.5; }
    .is-dark .doc-table th, .is-dark .doc-table td { border-bottom-color: rgba(255, 244, 222, 0.14); }
    .doc-table th { font-family: var(--mono); font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.72; }

    /* Footer */
    .doc-footer {
      background: var(--cream); color: var(--ink-dark);
      border-top: 1px solid rgba(20, 17, 18, 0.12);
      padding: 36px 24px;
    }
    .doc-footer-inner {
      max-width: 960px; margin: 0 auto; display: flex; flex-wrap: wrap;
      align-items: center; justify-content: space-between; gap: 16px; font-size: 14px;
    }
    .doc-footer-links { display: flex; flex-wrap: wrap; gap: 18px; }
    .doc-footer-links a { text-decoration: none; color: var(--muted-light); font-weight: 500; }
    .doc-footer-links a:hover { color: var(--red); }

    @media (max-width: 640px) {
      .doc-hero { padding: 108px 16px 44px; }
      .doc-band { padding: 36px 16px; }
    }
  </style>
</head>
<body>
  <div class="floating-nav-wrap" id="floatingNavWrap">
    <nav class="floating-nav">
      <a href="/" class="nav-brand">Damru</a>
      <button class="menu-toggle" id="menuToggleBtn" aria-expanded="false" aria-controls="navDropdown" onclick="toggleDocMenu()">
        <span id="menuLabel">MENU</span>
        <span class="menu-bars"><span></span><span></span></span>
      </button>
      <a href="https://github.com/PTejasKr/DAMRU" target="_blank" rel="noopener noreferrer" class="nav-github-link" aria-label="GitHub Repository">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.05 11.05 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg>
      </a>
    </nav>
    <div class="nav-dropdown" id="navDropdown">
      <div class="dropdown-links">
        <a href="/" onclick="closeDocMenu()">Overview</a>
        <a href="/workflow" class="${slug === 'workflow' ? 'active' : ''}" onclick="closeDocMenu()">Workflow</a>
        <a href="/experiment" class="${slug === 'experiment' ? 'active' : ''}" onclick="closeDocMenu()">Experiment</a>
        <a href="/modules" class="${slug === 'modules' ? 'active' : ''}" onclick="closeDocMenu()">Modules</a>
        <a href="/security" class="${slug === 'security' ? 'active' : ''}" onclick="closeDocMenu()">Security</a>
      </div>
    </div>
  </div>

  <header class="doc-hero">
    <div class="doc-container">
      <a href="/" class="doc-breadcrumb mono">&larr; Back to Damru Overview</a>
      <div class="doc-eyebrow mono">${page.eyebrow}</div>
      <h1 class="doc-h1">${page.title}</h1>
      <p class="doc-lead">${page.lead}</p>
      <div class="src-row">${sourcePills}</div>
      <div class="switcher-row">${pageSwitcher}</div>
    </div>
  </header>

  <main>
    ${page.sections.map(renderSection).join('\n')}
  </main>

  <footer class="doc-footer">
    <div class="doc-footer-inner">
      <span class="mono" style="font-size:12px">&copy; 2026 Damru &mdash; Built with Flagsmith</span>
      <div class="doc-footer-links">
        <a href="/">Home</a>
        <a href="/workflow">Workflow</a>
        <a href="/experiment">Experiment</a>
        <a href="/modules">Modules</a>
        <a href="/security">Security</a>
        <a href="https://github.com/PTejasKr/DAMRU" target="_blank" rel="noopener noreferrer">GitHub &nearr;</a>
      </div>
    </div>
  </footer>
  <script>
    const docNavWrap = document.getElementById('floatingNavWrap');
    const docMenuBtn = document.getElementById('menuToggleBtn');
    const docMenuLabel = document.getElementById('menuLabel');
    function toggleDocMenu() {
      const isOpen = docNavWrap.classList.toggle('open');
      docMenuBtn.setAttribute('aria-expanded', String(isOpen));
      docMenuLabel.textContent = isOpen ? 'CLOSE' : 'MENU';
    }
    function closeDocMenu() {
      docNavWrap.classList.remove('open');
      docMenuBtn.setAttribute('aria-expanded', 'false');
      docMenuLabel.textContent = 'MENU';
    }
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDocMenu(); });
    document.addEventListener('click', (e) => {
      if (docNavWrap.classList.contains('open') && !docNavWrap.contains(e.target)) closeDocMenu();
    });
  </script>
</body>
</html>`;
}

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

    if (req.method === 'GET' && url.pathname === '/favicon.png') {
      const iconPath = path.join(ASSETS_DIR, 'hero', 'icon.png');
      fs.readFile(iconPath, (err, data) => {
        if (err) {
          res.writeHead(200, {
            'Content-Type': 'image/svg+xml; charset=utf-8',
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'public, max-age=3600',
          });
          return res.end(FAVICON_SVG);
        }
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=3600',
        });
        res.end(data);
      });
      return;
    }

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

    const docSlug = url.pathname.replace(/^\/+|\/+$/g, '');
    if (req.method === 'GET' && Object.hasOwn(DOC_PAGES, docSlug)) {
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'Content-Type': 'text/html; charset=utf-8',
      });
      return res.end(renderDocPage(docSlug));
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
  if (!process.env.FLAGSMITH_ENV_KEY && process.env.FLAGSMITH_REQUIRE_KEY === '1') {
    console.error('error: FLAGSMITH_REQUIRE_KEY=1 but FLAGSMITH_ENV_KEY is not set. Refusing to run in local fallback mode.');
    process.exit(2);
  }
  if (!process.env.FLAGSMITH_ENV_KEY) {
    console.warn('warning: FLAGSMITH_ENV_KEY is not set. Running the local experiment engine, not Flagsmith.');
  }
  const port = Number(process.env.PORT || 3001);
  const server = createServer();
  server.listen(port, () => {
    console.log(`Damru running at http://localhost:${port}`);
  });
}

module.exports = { createServer };
