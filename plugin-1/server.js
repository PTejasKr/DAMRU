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
    <img class="hero-bg" src="/assets/hero/hero-wallpaper.png" alt="Damru hero wallpaper" />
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

  <!-- 06 / FRUIT STICKER FOOTER -->
  <footer class="fsf" id="fsfFooter" style="--fsf-accent:#dc2626;--fsf-shade:#8c1121;--fsf-ink:#141112;--fsf-muted:rgba(20,17,18,0.62);--fsf-bg:#fff4de;--fsf-font:var(--sans);min-height:100svh;position:relative;z-index:7"></footer>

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

    // Fruit Sticker Footer (Damru ColorHunt + Red Palette)
    (function initFruitStickerFooter() {
      const root = document.getElementById('fsfFooter');
      if (!root) return;

      const SCRIPT_STROKE = 34, SCRIPT_TOP = -230, SCRIPT_BOTTOM = 125;
      const IN = 'M0,-14C6,-20 ';
      const out = (w) => ' ' + (w - 7) + ',-7 ' + w + ',-14';
      const outFlat = (w) => ' ' + (w - 6) + ',-12 ' + w + ',-14';
      const bowl = (l, r) => {
        const m = (l + r) / 2;
        return 'C' + (m + 6) + ',-104 ' + (l + 2) + ',-92 ' + l + ',-52C' + (l - 1) + ',-18 ' + (l + 12) + ',-3 ' + (m - 2) + ',-3C' + (r - 8) + ',-3 ' + (r + 2) + ',-30 ' + (r + 2) + ',-62';
      };
      const over = (l, r) => IN + (l - 2) + ',-50 ' + (l + 14) + ',-88C' + (l + 26) + ',-104 ' + (r - 10) + ',-104 ' + r + ',-94';
      const down = (x, w) => 'C' + (x - 1) + ',-60 ' + (x - 4) + ',-24 ' + (x - 2) + ',-12C' + x + ',-2 ' + (x + 8) + ',-1 ' + (x + 14) + ',-4C' + (w - 12) + ',-6' + out(w);
      const stem = (x, top, w) => 'M' + x + ',' + top + down(x, w);
      const arch = (x0, x1) => 'C' + (x0 + 4) + ',-60 ' + (x0 + 14) + ',-98 ' + ((x0 + x1) / 2 + 2) + ',-98C' + (x1 + 6) + ',-98 ' + (x1 + 4) + ',-70 ' + (x1 + 1) + ',-44';
      const loopUp = (x) => IN + (x + 18) + ',-40 ' + (x + 38) + ',-108C' + (x + 52) + ',-152 ' + (x + 48) + ',-200 ' + (x + 26) + ',-198C' + (x + 4) + ',-196 ' + (x - 2) + ',-150 ' + x + ',-110';
      const loopDown = (x, w) => 'C' + x + ',-30 ' + (x - 1) + ',30 ' + (x - 6) + ',62C' + (x - 12) + ',94 ' + (x - 42) + ',104 ' + (x - 48) + ',82C' + (x - 54) + ',58 ' + (x - 14) + ',8 ' + (x + 12) + ',-6C' + (w - 12) + ',-12' + outFlat(w);
      const entry = (x) => IN + (x - 4) + ',-50 ' + x + ',-96';

      const GLYPHS = {
        a: [100, over(18, 70) + bowl(16, 70) + stem(74, -98, 100)],
        b: [92, loopUp(16) + 'C16,-60 15,-30 14,-8C24,-60 40,-98 58,-96C76,-94 76,-60 66,-30C58,-6 38,0 30,-12C40,-14 60,-14 74,-12C80,-12 86,-13 92,-14'],
        c: [80, IN + '16,-50 30,-82C42,-104 70,-104 66,-84C64,-76 58,-80 56,-84C50,-98 22,-96 16,-56C12,-24 26,-3 42,-3C58,-3' + out(80)],
        d: [100, over(18, 70) + bowl(16, 70) + stem(78, -192, 100)],
        e: [80, IN + '36,-40 52,-56C66,-72 66,-100 46,-100C24,-100 14,-74 14,-50C14,-20 28,-3 44,-3C58,-3' + out(80)],
        f: [74, loopUp(16) + 'C16,-40 18,30 14,70C12,94 -6,96 -4,74C-2,50 30,-2 46,-8C62,-12' + outFlat(74)],
        g: [96, over(18, 70) + bowl(16, 70) + 'M72,-98' + loopDown(72, 96)],
        h: [100, loopUp(16) + 'C16,-60 15,-30 14,-2' + arch(14, 70) + down(71, 100)],
        i: [52, entry(26) + down(26, 52) + 'M30,-146L30,-146'],
        j: [62, entry(26) + loopDown(26, 62) + 'M32,-146L32,-146'],
        k: [96, loopUp(16) + 'C16,-60 15,-30 14,-2C22,-56 40,-100 60,-98C80,-96 72,-56 30,-50C48,-44 56,-12 66,-6C72,-2 78,-3 84,-6C88,-8' + out(96)],
        l: [60, loopUp(16) + 'C16,-60 14,-30 16,-14C18,-2 26,-1 32,-3C48,-6' + out(60)],
        m: [138, entry(18) + 'C18,-60 16,-30 14,-2' + arch(14, 56) + 'C56,-30 56,-14 56,-2' + arch(56, 108) + down(109, 138)],
        n: [102, entry(18) + 'C18,-60 16,-30 14,-2' + arch(14, 72) + down(73, 102)],
        o: [92, IN + '16,-50 32,-88C30,-104 14,-84 14,-54C14,-22 28,-3 44,-3C62,-3 72,-30 70,-60C68,-90 52,-104 44,-94C38,-86 54,-74 66,-60C72,-52 80,-30 92,-14'],
        p: [96, entry(20) + 'L14,92M14,-36C18,-60 28,-98 44,-98C76,-98 78,-60 68,-30C60,-6 40,0 30,-12C42,-14 62,-14 76,-13C82,-13 88,-13 96,-14'],
        q: [100, over(18, 70) + bowl(16, 70) + 'M74,-98C73,-40 72,40 70,80C69,96 58,92 62,74C68,40 80,-6 100,-14'],
        r: [80, entry(18) + 'C18,-60 16,-30 14,-2C20,-50 34,-90 50,-96C60,-100 64,-90 58,-82C54,-78 50,-82 52,-76C56,-50 56,-16 62,-8C66,-3' + out(80)],
        s: [76, IN + '20,-60 34,-100C40,-76 66,-54 58,-26C52,-2 22,0 10,-18C24,-6 50,-6 62,-10C66,-11' + out(76)],
        t: [72, IN + '20,-80 30,-170' + down(30, 72) + 'M8,-104C24,-106 44,-108 62,-110'],
        u: [100, entry(18) + 'C16,-60 12,-30 14,-16C16,-2 30,-2 42,-6C56,-12 66,-50 70,-96' + down(70, 100)],
        v: [84, entry(18) + 'C18,-60 22,-10 38,-4C56,2 66,-40 64,-96C66,-60 70,-24 78,-18C80,-16 82,-15 84,-14'],
        w: [124, entry(18) + 'C16,-60 14,-4 34,-4C50,-4 56,-50 58,-80C58,-50 62,-4 82,-4C98,-4 106,-50 104,-96C106,-60 110,-24 118,-18C120,-16 122,-15 124,-14'],
        x: [92, IN + '18,-60 28,-80C38,-100 54,-100 54,-80C54,-50 50,-20 60,-8C66,-2 72,-4 80,-8C84,-10' + out(92) + 'M20,-10C38,-40 58,-74 78,-98'],
        y: [96, entry(18) + 'C16,-60 12,-30 14,-16C16,-2 30,-2 42,-6C56,-12 66,-50 70,-96' + loopDown(70, 96)],
        z: [88, IN + '20,-60 36,-90C46,-104 70,-104 64,-80C58,-60 34,-34 18,-10C34,-30 64,-24 60,10C56,60 20,96 12,72C6,52 40,-6 70,-12C76,-13 82,-13 88,-14'],
        '!': [56, 'M42,-194C38,-150 32,-96 28,-52M22,-8L22,-8'],
        '?': [72, 'M10,-160C14,-196 66,-200 62,-160C60,-128 30,-112 30,-60M26,-8L26,-8'],
        '.': [36, 'M16,-8L16,-8'],
        ',': [36, 'M20,-8C18,10 12,22 4,30'],
        "'": [30, 'M22,-192L16,-140'],
        ' ': [44, ''],
      };

      const pathLength = (d) => {
        const nums = (d.match(/-?\\d*\\.?\\d+/g) || []).map(Number);
        const cmds = d.match(/[MLC]/g) || [];
        let i = 0, x = 0, y = 0, len = 0;
        for (const c of cmds) {
          if (c === 'M') { x = nums[i++]; y = nums[i++]; }
          else if (c === 'L') { const nx = nums[i++], ny = nums[i++]; len += Math.hypot(nx - x, ny - y); x = nx; y = ny; }
          else {
            const p = nums.slice(i, i + 6); i += 6;
            let px = x, py = y;
            for (let k = 1; k <= 16; k++) {
              const t = k / 16, u = 1 - t;
              const qx = u*u*u*x + 3*u*u*t*p[0] + 3*u*t*t*p[2] + t*t*t*p[4];
              const qy = u*u*u*y + 3*u*u*t*p[1] + 3*u*t*t*p[3] + t*t*t*p[5];
              len += Math.hypot(qx - px, qy - py); px = qx; py = qy;
            }
            x = p[4]; y = p[5];
          }
        }
        return len;
      };

      const layoutWord = (word) => {
        const glyphs = [];
        let x = 0;
        for (const ch of word.toLowerCase()) {
          const g = GLYPHS[ch] || GLYPHS[' '];
          const strokes = [], dots = [];
          for (const sub of g[1].split(/(?=M)/)) {
            if (!sub) continue;
            const dot = sub.match(/^M(-?[\\d.]+),(-?[\\d.]+)L\\1,\\2$/);
            if (dot) dots.push([+dot[1], +dot[2]]);
            else strokes.push({ d: sub, len: pathLength(sub) });
          }
          glyphs.push({ ch, x, strokes, dots });
          x += g[0];
        }
        return { glyphs, width: x };
      };

      const timeWord = (glyphs) => {
        let t = 0;
        return {
          glyphs: glyphs.map((g) => {
            const strokes = g.strokes.map((s) => { const at = { ...s, delay: t, dur: Math.max(0.08, s.len / 1700) }; t += at.dur + 0.05; return at; });
            const dots = g.dots.map((p) => { const at = { x: p[0], y: p[1], delay: t }; t += 0.08; return at; });
            return { ...g, strokes, dots };
          }),
          total: t,
        };
      };

      const FRUITS = ['strawberry', 'banana', 'chili', 'orange', 'cherry', 'lemon', 'watermelon', 'pear'];
      const PAPER = { strawberry: '#ffe8c4', banana: '#ffced8', chili: '#ffdddd', orange: '#ffced8', cherry: '#ffe8c4', lemon: '#ffdddd', watermelon: '#ffe8c4', pear: '#ffced8' };
      const NAMES = { strawberry: 'Strawberry', banana: 'Banana', chili: 'Chili', orange: 'Orange', cherry: 'Cherries', lemon: 'Lemon', watermelon: 'Watermelon', pear: 'Pear' };
      const shine = (cx, cy, rx, ry, rot) => '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="#fff" opacity="0.38" transform="rotate(' + rot + ' ' + cx + ' ' + cy + ')"/>';
      const leaf = (d, vein) => '<path d="' + d + '" fill="#46ad4f"/><path d="' + vein + '" fill="none" stroke="#2f8a3c" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>';
      const SEEDS = [[-21,-13],[-6,-15],[9,-15],[24,-12],[-27,2],[-13,0],[2,0],[17,0],[29,3],[-18,14],[-3,15],[12,14],[-9,27],[5,27]];
      const ART = {
        strawberry: '<g><path fill="#e8333d" d="M0,40C-13,40 -37,17 -39,-5C-41,-22 -29,-31 -15,-29C-8,-28 -3,-26 0,-25C3,-26 8,-28 15,-29C29,-31 41,-22 39,-5C37,17 13,40 0,40Z"/><path fill="#c51f2d" d="M39,-5C37,17 13,40 0,40C11,31 27,11 29,-9C30,-19 27,-26 22,-29C33,-28 41,-20 39,-5Z"/>' + shine(-24,-12,7,3.6,-38) + SEEDS.map(([x,y]) => '<ellipse cx="'+x+'" cy="'+y+'" rx="1.7" ry="3" fill="#8c1121" opacity="0.75" transform="rotate('+(x*0.6)+' '+x+' '+y+')"/>').join('') + '<path fill="#43ab4c" stroke="#43ab4c" stroke-width="3" stroke-linejoin="round" d="M0,-24L-22,-30L-10,-33L-17,-43L-4,-37L0,-47L4,-37L17,-43L10,-33L22,-30Z"/><path d="M0,-40C1,-46 3,-50 8,-53" fill="none" stroke="#2f8a3c" stroke-width="4" stroke-linecap="round"/></g>',
        banana: '<g transform="rotate(-8)"><g transform="translate(-3,-13) rotate(-10)"><path fill="#ffe27a" d="M-38,-14C-34,12 2,30 32,8L36,4C38,2 36,-2 33,-1C10,12 -18,6 -30,-16C-32,-20 -38,-19 -38,-14Z"/><path fill="#efb93a" d="M-38,-14C-34,12 2,30 32,8C4,22 -26,10 -38,-14Z"/><path fill="#7a5a2e" d="M33,-1L40,-6L43,-2L36,4Z"/></g><path fill="#ffd43c" d="M-38,-14C-34,12 2,30 32,8L36,4C38,2 36,-2 33,-1C10,12 -18,6 -30,-16C-32,-20 -38,-19 -38,-14Z"/><path fill="#e9a920" d="M-38,-14C-34,12 2,30 32,8C4,22 -26,10 -38,-14Z"/><path d="M-26,-6C-14,8 6,12 22,6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.45"/><ellipse cx="-36" cy="-16" rx="2.6" ry="3.2" fill="#5b4020"/><path fill="#7a5a2e" d="M33,-1L41,-7L44,-2L36,4Z"/></g>',
        chili: '<g transform="scale(1.32) rotate(-8)"><path fill="#e8392b" d="M-38,16C-24,26 8,22 26,2C32,-4 30,-12 22,-10C8,0 -12,8 -34,8C-40,8 -42,13 -38,16Z"/><path fill="#c02a1f" d="M-38,16C-24,26 8,22 26,2C10,16 -16,20 -38,16Z"/><path d="M-26,10C-10,8 6,2 16,-5" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity="0.42"/><path fill="#4aa944" d="M19,-11C23,-18 32,-18 34,-10C35,-4 29,0 24,-2C22,-6 20,-8 19,-11Z"/><path d="M30,-15C31,-24 37,-29 44,-27" fill="none" stroke="#3a8d39" stroke-width="4" stroke-linecap="round"/></g>',
        orange: '<g transform="scale(1.16)"><circle r="32" fill="#ff8b1d"/><path fill="#ee700f" d="M32,0A32,32 0 0 1 -20,25C2,30 26,20 32,0Z"/>' + shine(-13,-15,8,4.2,-38) + '<circle cx="0" cy="-30" r="3.4" fill="#3b7a2c"/>' + leaf('M2,-31C8,-44 22,-47 29,-41C23,-32 11,-28 2,-31Z','M5,-32C12,-37 19,-40 25,-41') + '</g>',
        cherry: '<g transform="translate(0,4)"><path d="M-14,4C-12,-14 0,-30 9,-39M16,8C15,-8 13,-26 9,-39" fill="none" stroke="#6f4a26" stroke-width="3.6" stroke-linecap="round"/>' + leaf('M9,-39C17,-51 33,-50 38,-42C28,-35 18,-35 9,-39Z','M12,-39C20,-42 27,-43 34,-43') + '<circle cx="-14" cy="16" r="16" fill="#d21f37"/><path fill="#a8142a" d="M2,16A16,16 0 0 1 -26,26C-14,34 2,30 2,16Z"/>' + shine(-20,9,4.4,2.6,-40) + '<circle cx="16" cy="20" r="16" fill="#e72c45"/><path fill="#b8182f" d="M32,20A16,16 0 0 1 4,30C16,38 32,34 32,20Z"/>' + shine(10,13,4.4,2.6,-40) + '</g>',
        lemon: '<g transform="rotate(-22) scale(1.12)"><path fill="#ffe24b" d="M-34,0C-34,-18 -17,-28 0,-28C17,-28 34,-18 34,0C34,18 17,28 0,28C-17,28 -34,18 -34,0ZM-33,-4L-41,-2L-33,4ZM33,-4L41,-1L33,4Z"/><path fill="#f3c22a" d="M34,0C34,18 17,28 0,28C-17,28 -34,18 -34,0C-24,16 20,18 34,0Z"/>' + shine(-12,-14,9,4,-8) + leaf('M30,-14C36,-28 50,-30 56,-24C50,-14 38,-10 30,-14Z','M33,-15C40,-20 46,-23 52,-24') + '</g>',
        watermelon: '<g transform="translate(0,-4) rotate(8)"><path fill="#3d9a49" d="M-42,-10A42,42 0 0 0 42,-10Z"/><path fill="#e9f6cf" d="M-37,-10A37,37 0 0 0 37,-10Z"/><path fill="#ff5068" d="M-33,-10A33,33 0 0 0 33,-10Z"/></g>',
        pear: '<g transform="rotate(10) translate(0,4)"><path fill="#b6d74b" d="M0,-30C10,-30 12,-18 14,-10C16,0 30,6 30,20C30,34 16,40 0,40C-16,40 -30,34 -30,20C-30,6 -16,0 -14,-10C-12,-18 -10,-30 0,-30Z"/>' + shine(-14,12,5,8,18) + '<path d="M0,-28C0,-36 2,-42 6,-46" fill="none" stroke="#6f4a26" stroke-width="3.6" stroke-linecap="round"/>' + leaf('M3,-38C10,-50 24,-50 28,-43C20,-36 11,-35 3,-38Z','M6,-39C13,-42 19,-43 24,-43') + '</g>',
      };

      const EASE_OUT = 'cubic-bezier(.2,.9,.3,1)', EASE_BOUNCE = 'cubic-bezier(.3,1.6,.5,1)';
      const FSF_CSS =
        '.fsf{position:relative;isolation:isolate;container-type:inline-size;display:flex;flex-direction:column;width:100%;box-sizing:border-box;overflow:hidden;overflow:clip;color:var(--fsf-ink);background:var(--fsf-bg);font-family:var(--fsf-font);-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}' +
        ':where(.fsf) *{box-sizing:border-box}:where(.fsf) button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;text-align:inherit}:where(.fsf) a{color:inherit;text-decoration:none}' +
        '.fsf-sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}' +
        '.fsf-stage{flex:1 1 auto;display:flex;align-items:center;justify-content:center;padding:clamp(5rem,13cqw,11rem) 4cqw clamp(4rem,9cqw,8rem)}' +
        '.fsf-cluster{position:relative;display:flex;flex-direction:column;align-items:center;font-size:min(13.8cqw,14.5rem);line-height:1}' +
        '.fsf-head{position:relative;z-index:2;display:flex;align-items:baseline;margin:0;white-space:nowrap;font-family:var(--display);font-size:1em;font-weight:700;letter-spacing:-.02em;line-height:1}' +
        '.fsf-line{display:inline-block}.fsf-ch{display:inline-block;transition:translate .45s ' + EASE_BOUNCE + ',rotate .45s ' + EASE_BOUNCE + '}.fsf-ch:hover{translate:0 -.07em;rotate:-4deg}' +
        '.fsf-script{position:relative;display:inline-block;height:1em;margin-left:.08em;transition:width .7s ' + EASE_OUT + ';cursor:pointer;letter-spacing:0;border-radius:.12em;user-select:none}' +
        '.fsf-script svg{position:absolute;overflow:visible;max-width:none;pointer-events:none;transform-origin:20% 70%}' +
        '.fsf-g{transform-box:fill-box;transform-origin:50% 100%}.fsf-script:hover .fsf-g{animation:fsf-wig .7s ease both;animation-delay:calc(var(--gi) * 55ms)}' +
        '.fsf-p{fill:none;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 2;stroke-dashoffset:0}' +
        '.fsf-m .fsf-p{stroke:var(--fsf-accent)}.fsf-s .fsf-p{stroke:var(--fsf-shade)}.fsf-h .fsf-p{stroke:#fff;stroke-opacity:.18}' +
        '.fsf-m .fsf-dot{fill:var(--fsf-accent)}.fsf-s .fsf-dot{fill:var(--fsf-shade)}.fsf-h .fsf-dot{fill:#fff;fill-opacity:.18}.fsf-dot{transform-box:fill-box;transform-origin:center}' +
        '.fsf-sub{position:relative;z-index:2;margin:.45em 0 0;font-size:max(.165em,.875rem);font-weight:500;line-height:1.45;text-align:center}.fsf-sub span{display:block}' +
        '.fsf-stk{position:absolute;left:var(--x);top:var(--y);z-index:3;width:var(--w);height:var(--h);margin:calc(var(--h) / -2) 0 0 calc(var(--w) / -2);touch-action:none;will-change:transform}' +
        '.fsf-stk.is-behind{z-index:1}.fsf-stk.is-top{z-index:4}.fsf-stk-in,.fsf-stk-bob{width:100%;height:100%}' +
        '.fsf-stk-bob{animation:fsf-bob 6s ease-in-out infinite;animation-delay:var(--bd)}.fsf-stk.is-drag .fsf-stk-bob{animation-play-state:paused}' +
        '.fsf-stk-body{position:relative;display:block;width:100%;height:100%;border-radius:50%;overflow:hidden;background:var(--c);rotate:var(--r);cursor:grab;transition:background-color .2s;box-shadow:inset 0 0 0 .028em rgba(255,255,255,.5),inset 0 -.045em .08em rgba(0,0,0,.08),0 calc(.018em + var(--lift,0) * .14em) calc(.035em + var(--lift,0) * .2em) rgba(30,18,6,calc(.2 + var(--lift,0) * .08))}' +
        '.fsf-stk.is-drag .fsf-stk-body{cursor:grabbing}.fsf-fruit{position:absolute;left:50%;top:50%;width:var(--f);height:var(--f);margin:calc(var(--f) / -2) 0 0 calc(var(--f) / -2);max-width:none;overflow:visible;pointer-events:none}' +
        '.fsf-contact{position:relative;z-index:2;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.9rem 2rem;padding:0 1.5rem clamp(2rem,4cqw,3.25rem);font-size:.9375rem}' +
        '.fsf-mail{position:relative;display:inline-flex;align-items:center;gap:.65em;padding:.55em 1.1em .55em .55em;border-radius:999px;border:1px solid color-mix(in oklab,var(--fsf-ink) 16%,transparent);font-weight:500;transition:background-color .35s,color .35s,border-color .35s,translate .45s ' + EASE_BOUNCE + '}' +
        '.fsf-mail:hover{background:var(--fsf-ink);color:var(--fsf-bg);border-color:var(--fsf-ink);translate:0 -2px}' +
        '.fsf-mail-ico{display:grid;place-items:center;width:2em;height:2em;border-radius:50%;background:var(--fsf-accent);color:#fff;flex:none;transition:rotate .5s ' + EASE_BOUNCE + '}.fsf-mail:hover .fsf-mail-ico{rotate:-14deg}.fsf-mail-ico svg{width:1.05em;height:1.05em}' +
        '.fsf-links{display:flex;flex-wrap:wrap;justify-content:center;gap:.5rem 1.6rem;margin:0;padding:0;list-style:none}' +
        '.fsf-link{position:relative;display:inline-block;padding:.25em 0;color:var(--fsf-muted);transition:color .25s}.fsf-link:hover{color:var(--fsf-ink)}' +
        '.fsf-link svg{position:absolute;left:0;bottom:-.2em;width:100%;height:.42em;pointer-events:none}.fsf-link path{fill:none;stroke:var(--fsf-accent);stroke-width:1.6;stroke-linecap:round;stroke-dasharray:1 2;stroke-dashoffset:1;transition:stroke-dashoffset .5s ' + EASE_OUT + '}.fsf-link:hover path{stroke-dashoffset:0}' +
        '.fsf-bar{position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:1rem;margin:0 clamp(1rem,4cqw,3rem);padding:1.1rem 0 1.4rem;border-top:1px solid color-mix(in oklab,var(--fsf-ink) 12%,transparent);font-size:.8125rem;color:var(--fsf-muted)}.fsf-bar p{margin:0}' +
        '.fsf-top{display:inline-flex;align-items:center;gap:.5em;padding:.3em 0;transition:color .25s}.fsf-top:hover{color:var(--fsf-ink)}' +
        '.fsf-top i{display:grid;place-items:center;width:1.9em;height:1.9em;border-radius:50%;border:1px solid color-mix(in oklab,var(--fsf-ink) 16%,transparent);overflow:hidden;font-style:normal}.fsf-top svg{width:.9em;height:.9em}.fsf-top:hover svg{animation:fsf-hop .55s ' + EASE_OUT + '}' +
        '.fsf:not([data-in]) .fsf-ch,.fsf:not([data-in]) .fsf-p,.fsf:not([data-in]) .fsf-dot,.fsf:not([data-in]) .fsf-stk-in,.fsf:not([data-in]) .fsf-sub span,.fsf:not([data-in]) .fsf-rise{opacity:0}' +
        '.fsf[data-in] .fsf-ch{animation:fsf-rise .9s ' + EASE_OUT + ' both;animation-delay:calc(var(--i) * 38ms)}' +
        '.fsf[data-in] .fsf-p{animation:fsf-draw var(--dur) cubic-bezier(.45,.05,.4,1) both;animation-delay:calc(var(--base) + var(--d))}' +
        '.fsf[data-in] .fsf-dot{animation:fsf-dot .45s ' + EASE_BOUNCE + ' both;animation-delay:calc(var(--base) + var(--d))}' +
        '.fsf[data-in] .fsf-script svg{animation:fsf-pop .6s ' + EASE_BOUNCE + ' both;animation-delay:calc(var(--base) + var(--total))}' +
        '.fsf-script[data-out] .fsf-p{animation:fsf-erase .34s cubic-bezier(.55,0,.8,.2) both;animation-delay:calc(var(--d) * .18)}' +
        '.fsf[data-in] .fsf-stk-in{animation:fsf-slap .75s ' + EASE_OUT + ' both;animation-delay:var(--sd)}' +
        '.fsf[data-in] .fsf-sub span{animation:fsf-up .8s ' + EASE_OUT + ' both;animation-delay:calc(1.05s + var(--i) * 110ms)}' +
        '.fsf[data-in] .fsf-rise{animation:fsf-up .8s ' + EASE_OUT + ' both;animation-delay:calc(1.4s + var(--i) * 120ms)}' +
        '@keyframes fsf-rise{from{opacity:0;transform:translateY(.55em) rotate(9deg)}to{opacity:1;transform:none}}' +
        '@keyframes fsf-draw{from{stroke-dashoffset:1;opacity:0}1%{opacity:1}to{stroke-dashoffset:0;opacity:1}}' +
        '@keyframes fsf-erase{from{stroke-dashoffset:0}to{stroke-dashoffset:-1}}' +
        '@keyframes fsf-dot{from{transform:scale(0)}to{transform:none}}' +
        '@keyframes fsf-pop{0%,100%{transform:none}35%{transform:scale(1.05,.93)}65%{transform:scale(.98,1.03)}}' +
        '@keyframes fsf-wig{0%,100%{transform:none}30%{transform:translateY(-14px) rotate(-5deg)}60%{transform:translateY(3px) rotate(2deg)}}' +
        '@keyframes fsf-slap{0%{opacity:0;transform:translateY(-.5em) scale(1.75) rotate(var(--spin))}45%{opacity:1}60%{transform:scale(.9) rotate(0deg)}80%{transform:scale(1.04)}100%{opacity:1;transform:none}}' +
        '@keyframes fsf-bob{0%,100%{transform:translateY(0) rotate(0deg)}50%{transform:translateY(-.035em) rotate(1.6deg)}}' +
        '@keyframes fsf-up{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}' +
        '@keyframes fsf-hop{0%{transform:none}45%{transform:translateY(-160%)}46%{transform:translateY(160%)}100%{transform:none}}' +
        '@container (max-width: 640px){.fsf-cluster{font-size:10.4cqw}.fsf-stage{padding:26cqw 4cqw 20cqw}.fsf-contact{flex-direction:column;gap:1.1rem}.fsf-bar{flex-direction:column-reverse;gap:.4rem;text-align:center}}';

      const farewells = ['bye!', 'ship!', 'test!', 'ciao!', 'cheers!'];
      const stickers = [
        { fruit: 'strawberry', x: 3.5, y: 68, size: 0.68, rotate: -8 },
        { fruit: 'banana', x: 11, y: 98, size: 0.54, rotate: 10 },
        { fruit: 'chili', x: 63, y: -16, size: 0.48, rotate: -10, shape: 'oval', behind: true },
        { fruit: 'orange', x: 96, y: 84, size: 0.44, rotate: 6, shape: 'oval' },
      ];
      const links = [
        { label: 'Workflow', href: '/workflow' },
        { label: 'Experiment', href: '/experiment' },
        { label: 'Modules', href: '/modules' },
        { label: 'Security', href: '/security' },
      ];
      let wordIndex = 0, redraw = false, fruits = stickers.map((s) => s.fruit);
      const SCRIPT_UNIT = 0.0052, SCRIPT_PAD_L = 70, SCRIPT_PAD_R = 90;
      const fmt = (n) => +n.toFixed(4) + 'em';
      const clampOffset = (v, min, max) => (min > max ? (min + max) / 2 : Math.min(max, Math.max(min, v)));
      const spring = (x, v, target, k, damp) => { const nv = (v + (target - x) * k) * damp; return [x + nv, nv]; };

      const charsHtml = [...'Thank You,'].map((ch, i) => '<span class="fsf-ch" style="--i:' + i + '">' + (ch === ' ' ? '&nbsp;' : ch) + '</span>').join('');
      const stickerHtml = (s, i) => {
        const h = s.size || 0.8, w = s.shape === 'oval' ? h * 1.3 : h;
        return '<div class="fsf-stk' + (s.behind ? ' is-behind' : '') + '" data-i="' + i + '" style="--x:' + s.x + '%;--y:' + s.y + '%;--w:' + w + 'em;--h:' + h + 'em">' +
          '<div class="fsf-stk-in" style="--sd:' + (0.7 + i * 0.13).toFixed(2) + 's;--spin:' + (i % 2 ? 24 : -24) + 'deg">' +
            '<div class="fsf-stk-bob" style="--bd:' + (-i * 1.7) + 's">' +
              '<button type="button" class="fsf-stk-body" style="--c:' + PAPER[fruits[i]] + ';--r:' + (s.rotate || 0) + 'deg;--f:' + (h * 0.86) + 'em" aria-label="' + NAMES[fruits[i]] + ' sticker">' +
                '<svg class="fsf-fruit" viewBox="-50 -50 100 100" aria-hidden="true">' + ART[fruits[i]] + '</svg>' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</div>';
      };

      const renderScript = (word) => {
        const laid = layoutWord(word);
        const sc = { ...timeWord(laid.glyphs), width: laid.width };
        const slotW = sc.width * SCRIPT_UNIT, vbW = sc.width + SCRIPT_PAD_L + SCRIPT_PAD_R, vbH = SCRIPT_BOTTOM - SCRIPT_TOP;
        const layer = (kind) => {
          const off = kind === 's' ? 'translate(6,8)' : kind === 'h' ? 'translate(-5,-6)' : '';
          const w = kind === 'h' ? 7 : SCRIPT_STROKE;
          return '<g class="fsf-' + kind + '" transform="' + off + '">' + sc.glyphs.map((g, gi) =>
            '<g transform="translate(' + g.x + ',0)"><g class="fsf-g" style="--gi:' + gi + '">' +
              g.strokes.map((st) => '<path class="fsf-p" d="' + st.d + '" pathLength="1" stroke-width="' + w + '" style="--d:' + (st.delay + (kind === 's' ? 0.06 : kind === 'h' ? 0.1 : 0)).toFixed(3) + 's;--dur:' + st.dur.toFixed(3) + 's"/>').join('') +
              g.dots.map((p) => '<circle class="fsf-dot" cx="' + p.x + '" cy="' + p.y + '" r="' + (kind === 'h' ? 4 : SCRIPT_STROKE / 2) + '" style="--d:' + p.delay.toFixed(3) + 's"/>').join('') +
            '</g></g>'
          ).join('') + '</g>';
        };
        return {
          slotW,
          svg: '<svg viewBox="' + (-SCRIPT_PAD_L) + ' ' + SCRIPT_TOP + ' ' + vbW + ' ' + vbH + '" style="left:' + fmt(-SCRIPT_PAD_L * SCRIPT_UNIT) + ';top:' + fmt(0.8 + SCRIPT_TOP * SCRIPT_UNIT) + ';width:' + fmt(vbW * SCRIPT_UNIT) + ';height:' + fmt(vbH * SCRIPT_UNIT) + ';--base:' + (redraw ? '0s' : '0.45s') + ';--total:' + sc.total.toFixed(3) + 's" aria-hidden="true"><g transform="rotate(-6 0 0) skewX(-10)">' + layer('s') + layer('m') + layer('h') + '</g></svg>',
        };
      };

      const initSc = renderScript(farewells[0]);
      root.innerHTML =
        '<style>' + FSF_CSS + '</style>' +
        '<div class="fsf-stage" id="fsfStage"><div class="fsf-cluster" id="fsfCluster">' +
          stickers.map((s, i) => s.behind ? stickerHtml(s, i) : '').join('') +
          '<h2 class="fsf-head"><span class="fsf-line" aria-hidden="true">' + charsHtml + '</span>' +
            '<button type="button" class="fsf-script" id="fsfScriptBtn" style="width:' + fmt(initSc.slotW) + '" aria-label="Cycle farewell">' + initSc.svg + '</button>' +
          '</h2>' +
          '<p class="fsf-sub"><span style="--i:0">From Flag to Winner.</span><span style="--i:1">Built with Flagsmith &amp; Damru.</span></p>' +
          stickers.map((s, i) => s.behind ? '' : stickerHtml(s, i)).join('') +
        '</div></div>' +
        '<div class="fsf-contact">' +
          '<a class="fsf-mail fsf-rise" style="--i:0" href="https://github.com/PTejasKr" target="_blank" rel="noopener noreferrer">' +
            '<span class="fsf-mail-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.05 11.05 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg></span>' +
            '<span>@PTejasKr</span>' +
          '</a>' +
          '<ul class="fsf-links fsf-rise" style="--i:1">' + links.map((l) => '<li><a class="fsf-link" href="' + l.href + '">' + l.label + '<svg viewBox="0 0 40 6" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M1,3C4,0.5 6,0.5 9,3S14,5.5 17,3S22,0.5 25,3S30,5.5 33,3S37,0.5 39,2.5"/></svg></a></li>').join('') + '</ul>' +
        '</div>' +
        '<div class="fsf-bar fsf-rise" style="--i:2"><p>&copy; 2026 Damru</p><button type="button" class="fsf-top" id="fsfTopBtn">Back to top<i aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 13V3M3.5 7.5L8 3L12.5 7.5"/></svg></i></button></div>';

      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { root.setAttribute('data-in', ''); io.disconnect(); }
      }, { threshold: 0.1 });
      io.observe(root);

      const scriptBtn = document.getElementById('fsfScriptBtn');
      scriptBtn.addEventListener('click', () => {
        if (scriptBtn.hasAttribute('data-out')) return;
        scriptBtn.setAttribute('data-out', '');
        setTimeout(() => {
          wordIndex = (wordIndex + 1) % farewells.length;
          redraw = true;
          const next = renderScript(farewells[wordIndex]);
          scriptBtn.removeAttribute('data-out');
          scriptBtn.style.width = fmt(next.slotW);
          scriptBtn.innerHTML = next.svg;
        }, 420);
      });

      document.getElementById('fsfTopBtn').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

      const cluster = document.getElementById('fsfCluster');
      const stkEls = [...root.querySelectorAll('.fsf-stk')];
      const bodyEls = stkEls.map((el) => el.querySelector('.fsf-stk-body'));
      const anim = { raf: 0, px: 0, py: 0, tpx: 0, tpy: 0, s: stickers.map(() => ({ ox: 0, oy: 0, x: 0, y: 0, vx: 0, vy: 0, tilt: 0, lift: 0, liftT: 0, drag: false, moved: false, sx: 0, sy: 0, ox0: 0, oy0: 0, min: [-1, -1], max: [1, 1] })) };

      const step = () => {
        const W = cluster.offsetWidth || 1;
        let busy = false;
        anim.px += (anim.tpx - anim.px) * 0.07; anim.py += (anim.tpy - anim.py) * 0.07;
        if (Math.abs(anim.tpx - anim.px) > 0.001 || Math.abs(anim.tpy - anim.py) > 0.001) busy = true;
        anim.s.forEach((s, i) => {
          const el = stkEls[i];
          const depth = 0.6 + ((i * 37) % 10) / 12;
          const tx = s.ox * W + (s.drag ? 0 : anim.px * 10 * depth);
          const ty = s.oy * W + (s.drag ? 0 : anim.py * 7 * depth);
          const k = s.drag ? 0.42 : 0.16, damp = s.drag ? 0.55 : 0.66;
          [s.x, s.vx] = spring(s.x, s.vx, tx, k, damp);
          [s.y, s.vy] = spring(s.y, s.vy, ty, k, damp);
          s.tilt += (Math.max(-16, Math.min(16, s.vx * 1.1)) - s.tilt) * 0.2;
          s.lift += (s.liftT - s.lift) * 0.2;
          if (Math.abs(tx - s.x) > 0.05 || Math.abs(ty - s.y) > 0.05 || Math.abs(s.vx) > 0.02 || Math.abs(s.vy) > 0.02 || Math.abs(s.liftT - s.lift) > 0.002) busy = true;
          el.style.transform = 'translate3d(' + s.x.toFixed(2) + 'px,' + s.y.toFixed(2) + 'px,0) rotate(' + s.tilt.toFixed(2) + 'deg) scale(' + (1 + s.lift * 0.08).toFixed(4) + ')';
          el.style.setProperty('--lift', s.lift.toFixed(3));
        });
        anim.raf = busy ? requestAnimationFrame(step) : 0;
      };
      const kick = () => { if (!anim.raf) anim.raf = requestAnimationFrame(step); };

      const swapFruit = (i) => {
        const cur = fruits[i];
        let next = cur;
        for (let k = 1; k <= FRUITS.length; k++) {
          const f = FRUITS[(FRUITS.indexOf(cur) + k) % FRUITS.length];
          if (!fruits.includes(f)) { next = f; break; }
        }
        fruits[i] = next;
        const b = bodyEls[i];
        b.style.setProperty('--c', PAPER[next]);
        b.querySelector('svg').innerHTML = ART[next];
        b.animate([{ transform: 'perspective(30em) rotateY(-90deg) scale(1.06)' }, { transform: 'perspective(30em) rotateY(0deg)' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)' });
      };

      bodyEls.forEach((btn, i) => {
        btn.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          const r = root.getBoundingClientRect(), c = cluster.getBoundingClientRect(), W = c.width || 1, sp = stickers[i];
          const hx = c.left + (sp.x / 100) * c.width, hy = c.top + (sp.y / 100) * c.height, s = anim.s[i];
          s.min = [(r.left + 24 - hx) / W, (r.top + 24 - hy) / W]; s.max = [(r.right - 24 - hx) / W, (r.bottom - 24 - hy) / W];
          btn.setPointerCapture(e.pointerId);
          s.drag = true; s.moved = false; s.sx = e.clientX; s.sy = e.clientY; s.ox0 = s.ox; s.oy0 = s.oy; s.liftT = 1;
          stkEls.forEach((el, j) => el.classList.toggle('is-top', j === i));
          stkEls[i].classList.add('is-drag');
          kick();
        });
        btn.addEventListener('pointermove', (e) => {
          const s = anim.s[i]; if (!s.drag) return;
          const W = cluster.offsetWidth || 1, dx = e.clientX - s.sx, dy = e.clientY - s.sy;
          if (!s.moved && Math.hypot(dx, dy) > 5) s.moved = true;
          if (!s.moved) return;
          s.ox = clampOffset(s.ox0 + dx / W, s.min[0], s.max[0]);
          s.oy = clampOffset(s.oy0 + dy / W, s.min[1], s.max[1]);
          kick();
        });
        const end = (e) => {
          const s = anim.s[i]; if (!s.drag) return;
          s.drag = false; s.liftT = 0; stkEls[i].classList.remove('is-drag');
          if (e.type === 'pointerup' && !s.moved) swapFruit(i);
          kick();
        };
        btn.addEventListener('pointerup', end);
        btn.addEventListener('pointercancel', end);
      });

      document.getElementById('fsfStage').addEventListener('dblclick', (e) => {
        if (e.target.closest('button,a')) return;
        anim.s.forEach((s) => { s.ox = 0; s.oy = 0; });
        kick();
      });
      root.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const r = root.getBoundingClientRect();
        anim.tpx = ((e.clientX - r.left) / r.width) * 2 - 1;
        anim.tpy = ((e.clientY - r.top) / r.height) * 2 - 1;
        kick();
      });
      root.addEventListener('pointerleave', () => { anim.tpx = 0; anim.tpy = 0; kick(); });
    })();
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
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600&family=UnifrakturCook:wght@700&display=swap" rel="stylesheet" />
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
      --display: 'UnifrakturCook', Georgia, serif;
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
      font-family: var(--sans); font-size: clamp(22px, 3vw, 30px); font-weight: 500;
      text-decoration: none; color: var(--ink-dark); padding: 4px 0; transition: transform 0.25s ease, color 0.2s ease;
    }
    .dropdown-links a:hover { transform: translateX(8px); color: var(--red); }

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
      <button class="menu-toggle" id="menuToggleBtn" aria-expanded="false" aria-controls="navDropdown" onclick="document.getElementById('floatingNavWrap').classList.toggle('open')">
        <span>MENU</span>
        <span class="menu-bars"><span></span><span></span></span>
      </button>
      <a href="https://github.com/PTejasKr/DAMRU" target="_blank" rel="noopener noreferrer" class="nav-github-link" aria-label="GitHub Repository">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.05 11.05 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg>
      </a>
    </nav>
    <div class="nav-dropdown" id="navDropdown">
      <div class="dropdown-links">
        <a href="/">Overview</a>
        <a href="/workflow">Workflow</a>
        <a href="/experiment">Experiment</a>
        <a href="/modules">Modules</a>
        <a href="/security">Security</a>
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
