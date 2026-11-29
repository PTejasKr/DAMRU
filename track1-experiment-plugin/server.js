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

const EMBED_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Damru Embed</title>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500&family=UnifrakturMaguntia&display=swap" rel="stylesheet" />
  <style>
    body { margin: 0; padding: 20px; background: #140f12; color: #fff4de; font-family: 'Plus Jakarta Sans', sans-serif; }
    .top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; font-size: 13px; }
    .title { font-family: 'UnifrakturMaguntia', serif; font-size: 22px; font-weight: 400; }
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
  <title>Damru — flagsmith-doctor</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500&family=UnifrakturMaguntia&display=swap" rel="stylesheet" />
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
      --display: 'UnifrakturMaguntia', Georgia, serif;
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
    .split-word { display: inline-flex; overflow: hidden; line-height: 1.02; }
    .split-char { display: inline-block; opacity: 0; will-change: transform, opacity; }
    .split-char.from-top { transform: translateY(-115%); }
    .split-char.from-bottom { transform: translateY(115%); }
    body.loaded .split-char { animation: charSettle 0.95s var(--ease) forwards; animation-delay: var(--d, 0s); }
    @keyframes charSettle { to { transform: translateY(0); opacity: 1; } }

    .mask-wrap { overflow: hidden; display: block; }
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
    .nav-live-pill { background: var(--red); color: var(--red-text); padding: 5px 12px; border-radius: 999px; font-size: 11px; font-weight: 500; }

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
    .hero-inner { position: relative; z-index: 2; }
    .mega-wordmark {
      font-family: var(--display);
      font-weight: 400;
      font-size: clamp(48px, 12.6vw, 188px);
      letter-spacing: -0.015em;
      line-height: 0.96;
      margin: 0;
      user-select: none;
      white-space: nowrap;
    }
    .utility-row { display: grid; grid-template-columns: 1fr 1fr auto; gap: 24px; align-items: start; margin-top: 22px; font-size: 13px; }
    .utility-nav { display: flex; flex-direction: column; gap: 4px; color: var(--muted-dark); }
    .utility-nav a:hover { color: var(--pink); }
    .hero-bottom { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; flex-wrap: wrap; margin-top: 64px; }
    .hero-h1 { font-family: var(--display); font-weight: 400; font-size: clamp(36px, 4.2vw, 60px); line-height: 1.06; margin: 0 0 22px; max-width: 560px; }

    /* CREAM BAND (#FFF4DE) */
    .band-cream { background: var(--cream); color: var(--ink-dark); border-top-left-radius: 28px; border-top-right-radius: 28px; padding: 84px 32px 96px; position: relative; z-index: 3; }
    .container { max-width: 1320px; margin: 0 auto; }
    .intro-story { max-width: 440px; font-size: 16px; line-height: 1.5; margin-bottom: 72px; }

    /* SCROLL-ZOOM INFINITY TUNNEL WITH FLANKING TEXT BEHIND (Screenshot 1 & 2) */
    .tunnel-showcase {
      position: relative;
      min-height: 520px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 108px;
      overflow: hidden;
      padding: 40px 0;
    }
    .tunnel-flank {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 24px;
      pointer-events: none;
      z-index: 1;
    }
    .tunnel-flank span {
      font-family: var(--display);
      font-size: clamp(24px, 3vw, 44px);
      color: var(--ink-dark);
    }
    .tunnel-stack {
      position: relative;
      width: min(520px, 76vw);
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
    .wf-keyword { font-family: var(--display); font-weight: 400; font-size: clamp(64px, 11vw, 168px); line-height: 0.86; margin: 16px 0 0; }
    .wf-right p { font-size: 16px; max-width: 440px; margin: 0 0 20px; color: var(--ink-dark); }
    .wf-thumb { width: 100%; max-width: 460px; border-radius: 16px; display: block; border: 1px solid var(--line-light); }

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
    .context-slot { border: 1px solid var(--line-light); border-radius: 20px; overflow: hidden; background: var(--peach); aspect-ratio: 4 / 5; display: flex; align-items: center; justify-content: center; transition: transform 0.4s var(--ease); }
    .context-slot:hover { transform: translateY(-6px); }
    .context-slot img { width: 100%; height: 100%; object-fit: cover; display: block; }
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
      .tunnel-flank { position: static; margin-bottom: 18px; padding: 0; flex-direction: column; gap: 6px; text-align: center; }
      .tunnel-showcase { flex-direction: column; min-height: auto; }
      .dropdown-links { margin-left: 0; }
    }
    @media (max-width: 480px) {
      .hero { padding: 16px 16px 28px; }
      .band-cream, .band-dark, .context-band, .band-dark-end { padding: 64px 16px; }
      .footer-full { padding: 84px 16px 20px; }
      .mega-wordmark { font-size: clamp(40px, 16vw, 72px); }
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
      <a href="#experiment" class="nav-live-pill mono" data-transition="Experiment">LIVE</a>
    </nav>
    <div class="nav-dropdown" id="navDropdown">
      <div class="nav-dropdown-inner">
        <div class="drawer-top">
          <div class="drawer-tagline">From Flag<br/>to Damru.</div>
          <div class="drawer-actions">
            <button class="drawer-pill" onclick="closeMenu()">CLOSE &times;</button>
            <a href="#experiment" class="drawer-pill" data-transition="Experiment" onclick="closeMenu()">LIVE ○</a>
          </div>
        </div>
        <div class="dropdown-links">
          <a href="#intro" data-transition="Overview" onclick="closeMenu()">Overview</a>
          <a href="#workflow" data-transition="Workflow" onclick="closeMenu()">Workflow</a>
          <a href="#experiment" data-transition="Experiment" onclick="closeMenu()">Experiment</a>
          <a href="#context-menus" data-transition="Context" onclick="closeMenu()">Context Menus</a>
          <a href="#security" data-transition="Security" onclick="closeMenu()">Security</a>
        </div>
        <h2 class="drawer-wordmark">Damru</h2>
      </div>
    </div>
  </div>

  <!-- 01 / HERO -->
  <header class="hero" id="top">
    <img class="hero-bg" src="/assets/hero/hero-studio.jpg" alt="Studio workspace" />
    <div class="hero-vignette"></div>
    <div class="hero-inner">
      <h2 class="mega-wordmark" id="heroBrand">Damru</h2>
      <div class="utility-row">
        <div class="utility-nav">
          <a href="#workflow" data-transition="Workflow">Workflow</a>
          <a href="#experiment" data-transition="Experiment">Experiment</a>
          <a href="#context-menus" data-transition="Context">Context Menus</a>
          <a href="#security" data-transition="Security">Security</a>
        </div>
        <div style="opacity:0.85">flagsmith-doctor // Local Dev &amp; Verify.<br/><span class="mono" style="font-size:11px;opacity:0.7" id="connMode">CONNECTING...</span></div>
        <a href="#experiment" class="pill-btn solid-red" data-transition="Verify">RUN DOCTOR <span class="pill-circle"></span></a>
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
        Damru (<code>flagsmith-doctor</code>) checks your machine in parallel, picks the smoothest Docker profile, orchestrates Flagsmith’s Makefiles, and proves it works by creating, evaluating, and deleting a real flag.
      </p>

      <!-- Scroll-Zooming Infinity Tunnel with Flanking Text Behind -->
      <div class="tunnel-showcase" id="tunnelShowcase">
        <div class="tunnel-flank">
          <span>One command. Every check.</span>
          <span>Zero guesswork.</span>
        </div>
        <div class="tunnel-stack" id="tunnelStack">
          <div class="tunnel-layer l1"><img src="/assets/animated-center/generic-center.jpg" alt="Tunnel layer 1" /></div>
          <div class="tunnel-layer l2"><img src="/assets/animated-center/generic-center.jpg" alt="Tunnel layer 2" /></div>
          <div class="tunnel-layer l3"><img src="/assets/animated-center/generic-center.jpg" alt="Tunnel layer 3" /></div>
          <div class="tunnel-layer l4"><img src="/assets/animated-center/generic-center.jpg" alt="Tunnel layer 4" /></div>
          <div class="tunnel-layer l5"><img src="/assets/animated-center/generic-center.jpg" alt="Tunnel layer 5" /></div>
        </div>
      </div>

      <!-- Stacked Partial-Cutout Sticky Panels -->
      <div class="cutout-stack" id="workflow">
        <div class="cutout-panel">
          <div>
            <div style="font-size:13px;opacity:0.65">F1 &amp; F2 // Under 2s</div>
            <h3 class="wf-keyword">Diagnose</h3>
          </div>
          <div class="wf-right">
            <p>Detect OS, WSL, RAM, CPU, and Docker/OrbStack/Podman in parallel. Verify <code>uv</code> against <code>.pre-commit-config.yaml</code>, Node 24 against <code>.nvmrc</code>, and npm 11.10+ with exact fix hints.</p>
            <img class="wf-thumb" src="/assets/workflow/workflow-experiment.jpg" alt="flagsmith-doctor diagnostics" />
          </div>
        </div>

        <div class="cutout-panel">
          <div>
            <div style="font-size:13px;opacity:0.65">F3, F4 &amp; F5 // Idempotent</div>
            <h3 class="wf-keyword">Orchestrate</h3>
          </div>
          <div class="wf-right">
            <p>Manage <code>api/.env-local</code> safely, select the <code>low</code> (&lt;16 GB) or <code>default</code> Compose profile, and call <code>make install-packages</code>, <code>npm install</code>, <code>make docker-up</code>, and <code>make django-migrate</code>.</p>
          </div>
        </div>

        <div class="cutout-panel">
          <div>
            <div style="font-size:13px;opacity:0.65">F6, F7 &amp; F8 // Live Proof</div>
            <h3 class="wf-keyword">Verify</h3>
          </div>
          <div class="wf-right">
            <p>Confirm <code>localhost:8000</code> responds, create a temporary <code>doctor-tmp-*</code> flag, evaluate it via <code>/api/v1/identities/</code>, delete it cleanly, and write <code>--json</code> + <code>.flagsmith-doctor/last-run.log</code>.</p>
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
              <span class="tier-name">Winner</span>
              <span class="tier-tag mono">BAYESIAN STATS</span>
            </div>
            <div class="tier-metric" id="kpiLift">+0%</div>
            <div class="tier-sub mono" id="kpiTotals">0 impressions // 0 conversions</div>
          </div>
          <div>
            <span class="red-badge mono" id="winnerBadge">COLLECTING DATA</span>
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

  <!-- 04 / CONTEXT MENUS IMAGE HOLDERS + ACCORDION -->
  <section class="context-band" id="context-menus">
    <div class="container">
      <div class="context-stage" data-reveal>
        <h2 class="context-title">Context Menus</h2>
        <div class="context-grid" id="contextGrid">
          <div class="context-slot"><img src="/assets/context-menus/generic-menu-1.jpg" alt="Context menu preview" /></div>
          <div class="context-slot"><div class="context-empty mono">assets/context-menus/<br/>Drop image 2 here</div></div>
          <div class="context-slot"><div class="context-empty mono">assets/context-menus/<br/>Drop image 3 here</div></div>
        </div>
      </div>

      <div class="acc-list" data-reveal>
        <div class="acc-row open" onclick="this.classList.toggle('open')">
          <div class="acc-head"><span>Data-Driven checks/*.toml</span><span class="acc-plus">+</span></div>
          <div class="acc-body">Contributors can add new prerequisite checks in <code>checks/*.toml</code> with <code>id</code>, <code>command</code>, <code>fix</code>, and <code>severity</code> without touching Rust core code.</div>
        </div>
        <div class="acc-row" onclick="this.classList.toggle('open')">
          <div class="acc-head"><span>Smart Runtime Profile Selection</span><span class="acc-plus">+</span></div>
          <div class="acc-body">Machines under 16 GB RAM automatically use the <code>low</code> profile (<code>docker/api/docker-compose.local.yml</code>, ~2.5 GB); 16 GB+ uses <code>default</code> (~4.5 GB), overridable via <code>--profile</code>.</div>
        </div>
        <div class="acc-row" onclick="this.classList.toggle('open')">
          <div class="acc-head"><span>Idempotent Makefile Orchestration</span><span class="acc-plus">+</span></div>
          <div class="acc-body"><code>make doctor</code> calls <code>flagsmith-doctor setup</code>, skipping unchanged <code>uv.lock</code> and <code>package-lock.json</code> steps on repeat runs.</div>
        </div>
        <div class="acc-row" onclick="this.classList.toggle('open')">
          <div class="acc-head"><span>Live Flagsmith End-to-End Proof (F6)</span><span class="acc-plus">+</span></div>
          <div class="acc-body">Creates a <code>doctor-tmp-*</code> flag via the Flagsmith REST API, evaluates it through <code>/api/v1/identities/</code>, and confirms deletion in a <code>finally</code> block.</div>
        </div>
      </div>
    </div>
  </section>

  <!-- 05 / SECURITY & FAQ -->
  <section class="band-dark-end">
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
            <code>flagsmith-doctor</code> enforces SP-01 through SP-12: secret redaction on all logs and atomic <code>.flagsmith-doctor/status.json</code>, local-only URL gating (<code>--allow-remote</code> required otherwise), argument-array subprocesses, and guaranteed <code>doctor-tmp-*</code> flag cleanup.
          </p>
          <a href="#faq" class="pill-btn solid-red" data-transition="FAQ">LEARN MORE <span class="pill-circle"></span></a>
        </div>
      </div>
    </div>

    <div class="faq-grid" id="faq" data-reveal>
      <h2 class="faq-title">Frequently asked<br/>questions</h2>
      <div>
        <div class="faq-item open" onclick="this.classList.toggle('open')">
          <div class="faq-q"><span>What commands does flagsmith-doctor support?</span><span class="acc-plus">+</span></div>
          <div class="faq-a"><code>check</code>, <code>setup</code> (or <code>make doctor</code>), <code>verify</code>, <code>report [--json]</code>, plus <code>--explain</code>, <code>--dry-run</code>, and <code>--profile low|default</code>.</div>
        </div>
        <div class="faq-item" onclick="this.classList.toggle('open')">
          <div class="faq-q"><span>What are the exit codes for CI?</span><span class="acc-plus">+</span></div>
          <div class="faq-a"><code>0</code> all pass, <code>1</code> warnings only, <code>2</code> failures, <code>3</code> usage error — with full machine-readable output via <code>--json</code>.</div>
        </div>
        <div class="faq-item" onclick="this.classList.toggle('open')">
          <div class="faq-q"><span>How does F6 prove Flagsmith works end to end?</span><span class="acc-plus">+</span></div>
          <div class="faq-a">It creates a temporary <code>doctor-tmp-*</code> flag via the REST API, evaluates it for an identity on <code>localhost:8000</code>, verifies the value, and confirms deletion.</div>
        </div>
      </div>
    </div>
  </section>

  <!-- 06 / FULL-SCREEN FOOTER (100vh in #FFCED8) -->
  <footer class="footer-full">
    <div class="utility-row" style="margin-top:0">
      <div class="utility-nav" style="color:rgba(20,17,18,0.75)">
        <a href="#workflow" data-transition="Workflow">Workflow</a>
        <a href="#experiment" data-transition="Experiment">Experiment</a>
        <a href="#context-menus" data-transition="Context">Context Menus</a>
        <a href="#security" data-transition="Security">Security</a>
      </div>
      <div>From Flag to Winner.</div>
      <a href="#top" class="pill-btn solid-red" data-transition="Damru">BACK TO TOP <span class="pill-circle"></span></a>
    </div>

    <div class="footer-mid">
      <div class="footer-links">
        <a href="#experiment" data-transition="Experiment">Experimentation</a>
        <a href="#workflow" data-transition="Workflow">Open Source</a>
        <a href="#security" data-transition="Security">Security</a>
      </div>
      <div style="font-size:18px;font-weight:500">Real telemetry, no guesswork.</div>
    </div>

    <h2 class="mega-wordmark" style="color:var(--ink-dark)">Damru</h2>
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
        if (data.contextMenus && data.contextMenus.length > 0) {
          contextGrid.replaceChildren();
          const totalSlots = Math.max(3, data.contextMenus.length);
          for (let i = 0; i < totalSlots; i++) {
            const slot = document.createElement('div');
            slot.className = 'context-slot';
            if (data.contextMenus[i]) {
              const img = document.createElement('img');
              img.src = data.contextMenus[i];
              img.alt = 'Context menu';
              slot.appendChild(img);
            } else {
              const empty = document.createElement('div');
              empty.className = 'context-empty mono';
              empty.textContent = 'assets/context-menus/ (ready for image ' + (i + 1) + ')';
              slot.appendChild(empty);
            }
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
      document.getElementById('winnerBadge').textContent = 'WINNER: ' + data.recommendedWinner.toUpperCase();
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
        left.textContent = f.name + ' (' + f.source + ')';
        const right = document.createElement('span');
        right.style.background = f.enabled ? 'var(--red)' : 'transparent';
        right.style.color = f.enabled ? 'var(--red-text)' : 'var(--muted-dark)';
        right.style.padding = f.enabled ? '2px 8px' : '0';
        right.style.borderRadius = '999px';
        right.textContent = (f.enabled ? 'ON' : 'OFF') + ' = ' + String(f.value);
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
      document.getElementById('connMode').textContent = data.source.toUpperCase() + ' // LIVE';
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
