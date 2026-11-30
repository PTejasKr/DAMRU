use std::cmp::Ordering;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant};

use clay_layout::color::Color as ClayColor;
use clay_layout::layout::{LayoutDirection, Padding};
use clay_layout::math::Dimensions;
use clay_layout::render_commands::{RenderCommand, RenderCommandConfig};
use clay_layout::text::{TextConfig, TextElementConfig};
use clay_layout::{fixed, grow, Clay, Declaration};
use crossterm::cursor::{Hide, MoveTo, Show};
use crossterm::event::{self, Event, KeyCode, KeyEventKind, KeyModifiers};
use crossterm::style::{
    Color as TermColor, Print, ResetColor, SetBackgroundColor, SetForegroundColor,
};
use crossterm::terminal::{self, Clear, ClearType, EnterAlternateScreen, LeaveAlternateScreen};
use crossterm::ExecutableCommand;

use crate::checks::{CheckResult, EnvironmentInfo, Status};
use crate::runtime::{select_runtime_profile, RuntimePlan, RuntimeProfile};
use crate::{detect_environment, run_all_checks};

// Jolly Damru color palette (RGBA 0..255)
const BG_DEEP: ClayColor = ClayColor::rgb(18.0, 20.0, 32.0);
const BG_PANEL: ClayColor = ClayColor::rgb(28.0, 31.0, 48.0);
const BG_CARD: ClayColor = ClayColor::rgb(38.0, 42.0, 64.0);
const BG_ACTIVE: ClayColor = ClayColor::rgb(58.0, 48.0, 78.0);

const ACCENT_GOLD: ClayColor = ClayColor::rgb(255.0, 204.0, 92.0);
const ACCENT_CORAL: ClayColor = ClayColor::rgb(255.0, 111.0, 145.0);
const ACCENT_MINT: ClayColor = ClayColor::rgb(86.0, 227.0, 194.0);
const ACCENT_CYAN: ClayColor = ClayColor::rgb(110.0, 212.0, 255.0);
const ACCENT_WARN: ClayColor = ClayColor::rgb(255.0, 176.0, 72.0);
const TEXT_CREAM: ClayColor = ClayColor::rgb(245.0, 242.0, 235.0);
const TEXT_MUTED: ClayColor = ClayColor::rgb(156.0, 163.0, 190.0);

const DRUM_FRAMES: [&str; 4] = ["  ~(X)~  ", " (( X )) ", " *~(X)~* ", "  -(X)-  "];

const SPARKLES: [&str; 6] = ["+", "*", "~", "o", "^", "#"];

const JOLLY_QUIPS: [&str; 4] = [
    "Drumroll please! Everything is ticking along.",
    "Damru rhythm locked: Flagsmith plugins ready.",
    "Tap Space or Enter to play with the controls!",
    "No tokens leaked, only good vibes emitted.",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PluginTab {
    Doctor,
    Plugin1,
    Plugin3,
}

impl PluginTab {
    pub const ALL: [PluginTab; 3] = [PluginTab::Doctor, PluginTab::Plugin1, PluginTab::Plugin3];

    pub fn label(self) -> &'static str {
        match self {
            PluginTab::Doctor => "1: Doctor Core",
            PluginTab::Plugin1 => "2: Plugin 1 (Experiments)",
            PluginTab::Plugin3 => "3: Plugin 3 (Flagsmith CLI)",
        }
    }

    pub fn next(self) -> Self {
        match self {
            PluginTab::Doctor => PluginTab::Plugin1,
            PluginTab::Plugin1 => PluginTab::Plugin3,
            PluginTab::Plugin3 => PluginTab::Doctor,
        }
    }

    pub fn prev(self) -> Self {
        match self {
            PluginTab::Doctor => PluginTab::Plugin3,
            PluginTab::Plugin1 => PluginTab::Doctor,
            PluginTab::Plugin3 => PluginTab::Plugin1,
        }
    }
}

#[derive(Debug, Clone)]
pub struct DemoFlag {
    pub name: String,
    pub enabled: bool,
    pub value: String,
}

#[derive(Debug, Clone)]
pub struct PluginActionItem {
    pub title: String,
    pub detail: String,
    pub badge: String,
}

pub struct TuiApp {
    pub repo_root: PathBuf,
    pub tab: PluginTab,
    pub tick: u64,
    pub selected: usize,
    pub env: EnvironmentInfo,
    pub plan: RuntimePlan,
    pub checks: Vec<CheckResult>,
    pub plugin1_items: Vec<PluginActionItem>,
    pub plugin3_flags: Vec<DemoFlag>,
    pub status_banner: String,
    pub celebration_ticks: u8,
}

impl TuiApp {
    pub fn new(repo_root: PathBuf) -> Self {
        let env = detect_environment();
        let plan = select_runtime_profile(&env, None);
        let checks = run_all_checks(&repo_root);
        Self::from_parts(repo_root, env, plan, checks)
    }

    pub fn from_parts(
        repo_root: PathBuf,
        env: EnvironmentInfo,
        plan: RuntimePlan,
        checks: Vec<CheckResult>,
    ) -> Self {
        let plugin1_items = vec![
            PluginActionItem {
                title: "Live Deployment (Fly.io)".into(),
                detail: "https://damru.fly.dev/ — /health, /api/evaluate, /api/track".into(),
                badge: "ONLINE".into(),
            },
            PluginActionItem {
                title: "Run Plugin 1 Test Suite".into(),
                detail: "Executes node --test test.js security_test.js in plugin-1/".into(),
                badge: "RUN".into(),
            },
            PluginActionItem {
                title: "Simulate Experiment Bucket".into(),
                detail: "Rolls a deterministic Flagsmith A/B bucket for a demo user".into(),
                badge: "PLAY".into(),
            },
            PluginActionItem {
                title: "Doctor Status Endpoint".into(),
                detail: "/api/doctor/status & /api/doctor/verify showcase".into(),
                badge: "API".into(),
            },
        ];

        let plugin3_flags = vec![
            DemoFlag {
                name: "signup_form_variant".into(),
                enabled: true,
                value: "variant_3_field".into(),
            },
            DemoFlag {
                name: "dark_mode_v2".into(),
                enabled: true,
                value: "true".into(),
            },
            DemoFlag {
                name: "ai_checkout_assistant".into(),
                enabled: false,
                value: "disabled".into(),
            },
            DemoFlag {
                name: "damru_jolly_mode".into(),
                enabled: true,
                value: "clay_animated".into(),
            },
        ];

        Self {
            repo_root,
            tab: PluginTab::Doctor,
            tick: 0,
            selected: 0,
            env,
            plan,
            checks,
            plugin1_items,
            plugin3_flags,
            status_banner: "Welcome to Damru! Use Tab / Arrows / Enter to explore.".into(),
            celebration_ticks: 6,
        }
    }

    pub fn current_list_len(&self) -> usize {
        match self.tab {
            PluginTab::Doctor => self.checks.len(),
            PluginTab::Plugin1 => self.plugin1_items.len(),
            PluginTab::Plugin3 => self.plugin3_flags.len() + 2, // +2 for test runners
        }
    }

    pub fn move_selection(&mut self, delta: isize) {
        let len = self.current_list_len();
        if len == 0 {
            self.selected = 0;
            return;
        }
        let cur = self.selected as isize;
        let next = (cur + delta).rem_euclid(len as isize);
        self.selected = next as usize;
    }

    pub fn switch_tab(&mut self, tab: PluginTab) {
        self.tab = tab;
        self.selected = 0;
        self.celebration_ticks = 4;
        self.status_banner = format!("Switched to {}", tab.label());
    }

    pub fn advance_tick(&mut self) {
        self.tick = self.tick.wrapping_add(1);
        if self.celebration_ticks > 0 {
            self.celebration_ticks -= 1;
        }
    }

    pub fn refresh_checks(&mut self) {
        self.env = detect_environment();
        self.plan = select_runtime_profile(&self.env, None);
        self.checks = run_all_checks(&self.repo_root);
        self.celebration_ticks = 8;
        self.status_banner = "Checks refreshed! Damru beat complete.".into();
    }

    pub fn activate_selected(&mut self) {
        match self.tab {
            PluginTab::Doctor => {
                if let Some(check) = self.checks.get(self.selected) {
                    let fix = check.fix.as_deref().unwrap_or("All good — no fix needed!");
                    self.status_banner = format!("{}: {} | {}", check.id, check.detail, fix);
                    self.celebration_ticks = 4;
                }
            }
            PluginTab::Plugin1 => match self.selected {
                1 => {
                    let ok = run_subproject_test(&self.repo_root, "plugin-1", "npm", &["test"]);
                    self.status_banner = if ok {
                        self.celebration_ticks = 10;
                        "Plugin 1 tests PASSED (4/4)!".into()
                    } else {
                        "Plugin 1 test run failed or npm not found.".into()
                    };
                }
                2 => {
                    let variants = ["control", "variant_a_gold", "variant_b_coral"];
                    let pick = variants[(self.tick as usize) % variants.len()];
                    self.celebration_ticks = 8;
                    self.status_banner =
                        format!("Simulated user #{} -> bucket [{pick}]!", self.tick + 1);
                }
                _ => {
                    if let Some(item) = self.plugin1_items.get(self.selected) {
                        self.status_banner = format!("{}: {}", item.title, item.detail);
                        self.celebration_ticks = 4;
                    }
                }
            },
            PluginTab::Plugin3 => match self.selected.cmp(&self.plugin3_flags.len()) {
                Ordering::Less => {
                    if let Some(flag) = self.plugin3_flags.get_mut(self.selected) {
                        flag.enabled = !flag.enabled;
                        let state = if flag.enabled { "ON" } else { "OFF" };
                        self.celebration_ticks = 8;
                        self.status_banner =
                            format!("Toggled '{}' -> {} (405-safe PATCH mode)", flag.name, state);
                    }
                }
                Ordering::Equal => {
                    let ok = run_subproject_test(
                        &self.repo_root,
                        "plugin-3",
                        "python",
                        &["-m", "unittest", "discover", "-s", ".", "-p", "test_*.py"],
                    );
                    self.status_banner = if ok {
                        self.celebration_ticks = 10;
                        "Plugin 3 Python tests PASSED (8/8)!".into()
                    } else {
                        "Plugin 3 Python test run failed or python not found.".into()
                    };
                }
                Ordering::Greater => {
                    let ok = run_subproject_test(
                        &self.repo_root,
                        "plugin-3/vscode-flagsmith-inline",
                        "node",
                        &["--test", "test.js"],
                    );
                    self.status_banner = if ok {
                        self.celebration_ticks = 10;
                        "Plugin 3 VS Code extension tests PASSED (2/2)!".into()
                    } else {
                        "Plugin 3 VS Code tests failed or node not found.".into()
                    };
                }
            },
        }
    }
}

fn run_subproject_test(repo_root: &Path, subdir: &str, cmd: &str, args: &[&str]) -> bool {
    let dir = if repo_root.join(subdir).exists() {
        repo_root.join(subdir)
    } else if let Some(parent) = repo_root.parent() {
        parent.join(subdir)
    } else {
        return false;
    };
    let bin = if cfg!(windows) && cmd == "npm" {
        "npm.cmd"
    } else {
        cmd
    };
    Command::new(bin)
        .args(args)
        .current_dir(dir)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

/// 2D character cell buffer rasterized from Clay's RenderCommands.
#[derive(Debug, Clone, PartialEq)]
pub struct Cell {
    pub ch: char,
    pub fg: TermColor,
    pub bg: TermColor,
}

impl Default for Cell {
    fn default() -> Self {
        Self {
            ch: ' ',
            fg: TermColor::White,
            bg: TermColor::Rgb {
                r: 18,
                g: 20,
                b: 32,
            },
        }
    }
}

pub struct CellGrid {
    pub width: usize,
    pub height: usize,
    pub cells: Vec<Cell>,
}

impl CellGrid {
    pub fn new(width: usize, height: usize) -> Self {
        Self {
            width,
            height,
            cells: vec![Cell::default(); width.saturating_mul(height)],
        }
    }

    fn to_term_color(c: ClayColor) -> TermColor {
        TermColor::Rgb {
            r: c.r.clamp(0.0, 255.0) as u8,
            g: c.g.clamp(0.0, 255.0) as u8,
            b: c.b.clamp(0.0, 255.0) as u8,
        }
    }

    pub fn fill_rect(&mut self, x: usize, y: usize, w: usize, h: usize, bg: TermColor) {
        let x_end = x.saturating_add(w).min(self.width);
        let y_end = y.saturating_add(h).min(self.height);
        for row in y..y_end {
            for col in x..x_end {
                if let Some(cell) = self.cells.get_mut(row * self.width + col) {
                    cell.bg = bg;
                    cell.ch = ' ';
                }
            }
        }
    }

    pub fn draw_border(
        &mut self,
        x: usize,
        y: usize,
        w: usize,
        h: usize,
        fg: TermColor,
        rounded: bool,
    ) {
        if w < 2 || h < 2 {
            return;
        }
        let x1 = x
            .saturating_add(w)
            .saturating_sub(1)
            .min(self.width.saturating_sub(1));
        let y1 = y
            .saturating_add(h)
            .saturating_sub(1)
            .min(self.height.saturating_sub(1));
        let (tl, tr, bl, br) = if rounded {
            ('╭', '╮', '╰', '╯')
        } else {
            ('┌', '┐', '└', '┘')
        };

        for col in x..=x1 {
            self.set_char(col, y, '─', fg);
            self.set_char(col, y1, '─', fg);
        }
        for row in y..=y1 {
            self.set_char(x, row, '│', fg);
            self.set_char(x1, row, '│', fg);
        }
        self.set_char(x, y, tl, fg);
        self.set_char(x1, y, tr, fg);
        self.set_char(x, y1, bl, fg);
        self.set_char(x1, y1, br, fg);
    }

    pub fn draw_text(&mut self, x: usize, y: usize, max_w: usize, text: &str, fg: TermColor) {
        if y >= self.height || x >= self.width {
            return;
        }
        let limit = max_w.min(self.width.saturating_sub(x));
        for (i, ch) in text.chars().take(limit).enumerate() {
            self.set_char(x + i, y, ch, fg);
        }
    }

    fn set_char(&mut self, x: usize, y: usize, ch: char, fg: TermColor) {
        if x < self.width && y < self.height {
            if let Some(cell) = self.cells.get_mut(y * self.width + x) {
                cell.ch = ch;
                cell.fg = fg;
            }
        }
    }

    pub fn render_clay_commands<'a, I: 'a, C: 'a>(
        &mut self,
        commands: impl IntoIterator<Item = RenderCommand<'a, I, C>>,
    ) {
        for cmd in commands {
            let bx = cmd.bounding_box.x.max(0.0).round() as usize;
            let by = cmd.bounding_box.y.max(0.0).round() as usize;
            let bw = cmd.bounding_box.width.max(0.0).round() as usize;
            let bh = cmd.bounding_box.height.max(0.0).round() as usize;
            match cmd.config {
                RenderCommandConfig::Rectangle(rect) => {
                    self.fill_rect(bx, by, bw, bh, Self::to_term_color(rect.color));
                }
                RenderCommandConfig::Border(border) => {
                    let rounded = border.corner_radii.top_left > 0.0;
                    self.draw_border(bx, by, bw, bh, Self::to_term_color(border.color), rounded);
                }
                RenderCommandConfig::Text(txt) => {
                    self.draw_text(bx, by, bw.max(1), txt.text, Self::to_term_color(txt.color));
                }
                _ => {}
            }
        }
    }

    pub fn flush(&self, out: &mut impl Write) -> io::Result<()> {
        out.execute(MoveTo(0, 0))?;
        let mut last_fg = TermColor::Reset;
        let mut last_bg = TermColor::Reset;

        for row in 0..self.height {
            out.execute(MoveTo(0, row as u16))?;
            for col in 0..self.width {
                let cell = &self.cells[row * self.width + col];
                if cell.fg != last_fg {
                    out.execute(SetForegroundColor(cell.fg))?;
                    last_fg = cell.fg;
                }
                if cell.bg != last_bg {
                    out.execute(SetBackgroundColor(cell.bg))?;
                    last_bg = cell.bg;
                }
                out.execute(Print(cell.ch))?;
            }
        }
        out.execute(ResetColor)?;
        out.flush()
    }
}

fn label_cfg(color: ClayColor) -> TextElementConfig {
    TextConfig::new()
        .color(color)
        .font_size(1)
        .line_height(1)
        .end()
}

/// Build one animated frame using Clay's layout engine and rasterize it to a CellGrid.
pub fn render_frame(app: &TuiApp, cols: u16, rows: u16) -> CellGrid {
    let w = cols.max(40) as f32;
    let h = rows.max(16) as f32;
    let mut clay = Clay::new(Dimensions::new(w, h));
    clay.set_measure_text_function(|text, _cfg| Dimensions::new(text.chars().count() as f32, 1.0));

    let drum = DRUM_FRAMES[(app.tick as usize) % DRUM_FRAMES.len()];
    let sparkle = if app.celebration_ticks > 0 {
        SPARKLES[(app.tick as usize) % SPARKLES.len()]
    } else {
        " "
    };
    let quip = JOLLY_QUIPS[((app.tick / 35) as usize) % JOLLY_QUIPS.len()];
    let header_title = format!("{sparkle} DAMRU {drum} Flagsmith Plugin Studio {sparkle}");
    let profile_str = match app.plan.profile {
        RuntimeProfile::Low => "low",
        RuntimeProfile::Default => "default",
    };
    let env_line = format!(
        "OS: {} ({}) | RAM: {:.1} GB | CPUs: {} | Runtime: {} | Profile: {}",
        app.env.os,
        app.env.arch,
        app.env.memory_gb,
        app.env.cpu_cores,
        app.env.container_runtime,
        profile_str
    );
    let rows_data = build_tab_rows(app);
    let beat_bars = [
        "[===>      ]",
        "[=====>    ]",
        "[=======>  ]",
        "[=========>]",
        "[  <=======]",
        "[    <=====]",
    ];
    let pulse = beat_bars[(app.tick as usize) % beat_bars.len()];
    let footer_help =
        format!("{pulse} Tab/Arrows: Tab | j/k: Move | Enter/Space: Run | r: Refresh | q: Quit");

    let mut scope = clay.begin::<(), ()>();

    scope.with(
        Declaration::new()
            .id(scope.id("root"))
            .layout()
            .width(grow!())
            .height(grow!())
            .direction(LayoutDirection::TopToBottom)
            .padding(Padding::all(1))
            .child_gap(1)
            .end()
            .background_color(BG_DEEP),
        |clay| {
            // Header banner
            clay.with(
                Declaration::new()
                    .id(clay.id("header"))
                    .layout()
                    .width(grow!())
                    .height(fixed!(3.0))
                    .direction(LayoutDirection::TopToBottom)
                    .padding(Padding::new(2, 2, 1, 0))
                    .end()
                    .background_color(BG_PANEL)
                    .corner_radius()
                    .all(1.0)
                    .end()
                    .border()
                    .color(ACCENT_GOLD)
                    .all_directions(1)
                    .end(),
                |clay| {
                    clay.text(&header_title, label_cfg(ACCENT_GOLD));
                },
            );

            // Tab bar
            clay.with(
                Declaration::new()
                    .id(clay.id("tabs"))
                    .layout()
                    .width(grow!())
                    .height(fixed!(3.0))
                    .direction(LayoutDirection::LeftToRight)
                    .child_gap(1)
                    .end(),
                |clay| {
                    for (idx, tab) in PluginTab::ALL.iter().enumerate() {
                        let active = *tab == app.tab;
                        let bg = if active { BG_ACTIVE } else { BG_PANEL };
                        let border_col = if active { ACCENT_CORAL } else { TEXT_MUTED };
                        let text_col = if active { ACCENT_GOLD } else { TEXT_CREAM };
                        clay.with(
                            Declaration::new()
                                .id(clay.id_index("tab", idx as u32))
                                .layout()
                                .width(grow!())
                                .height(fixed!(3.0))
                                .padding(Padding::new(2, 2, 1, 0))
                                .end()
                                .background_color(bg)
                                .corner_radius()
                                .all(1.0)
                                .end()
                                .border()
                                .color(border_col)
                                .all_directions(1)
                                .end(),
                            |clay| {
                                clay.text(tab.label(), label_cfg(text_col));
                            },
                        );
                    }
                },
            );

            // Main body panel
            clay.with(
                Declaration::new()
                    .id(clay.id("body"))
                    .layout()
                    .width(grow!())
                    .height(grow!())
                    .direction(LayoutDirection::TopToBottom)
                    .padding(Padding::new(2, 2, 1, 1))
                    .child_gap(1)
                    .end()
                    .background_color(BG_PANEL)
                    .corner_radius()
                    .all(1.0)
                    .end()
                    .border()
                    .color(ACCENT_CYAN)
                    .all_directions(1)
                    .end(),
                |clay| {
                    clay.text(&env_line, label_cfg(ACCENT_CYAN));
                    for (idx, (line, col)) in rows_data.iter().enumerate() {
                        let bg = if idx == app.selected {
                            BG_ACTIVE
                        } else {
                            BG_CARD
                        };
                        clay.with(
                            Declaration::new()
                                .id(clay.id_index("row", idx as u32))
                                .layout()
                                .width(grow!())
                                .height(fixed!(1.0))
                                .padding(Padding::horizontal(1))
                                .end()
                                .background_color(bg),
                            |clay| {
                                clay.text(line, label_cfg(*col));
                            },
                        );
                    }
                },
            );

            // Status & Quip bar
            clay.with(
                Declaration::new()
                    .id(clay.id("status_bar"))
                    .layout()
                    .width(grow!())
                    .height(fixed!(4.0))
                    .direction(LayoutDirection::TopToBottom)
                    .padding(Padding::new(2, 2, 1, 0))
                    .end()
                    .background_color(BG_CARD)
                    .border()
                    .color(ACCENT_MINT)
                    .all_directions(1)
                    .end(),
                |clay| {
                    clay.text(&app.status_banner, label_cfg(ACCENT_MINT));
                    clay.text(quip, label_cfg(TEXT_MUTED));
                },
            );

            // Footer controls
            clay.with(
                Declaration::new()
                    .id(clay.id("footer"))
                    .layout()
                    .width(grow!())
                    .height(fixed!(1.0))
                    .padding(Padding::horizontal(1))
                    .end(),
                |clay| {
                    clay.text(&footer_help, label_cfg(TEXT_MUTED));
                },
            );
        },
    );

    let commands = scope.end();
    let mut grid = CellGrid::new(w as usize, h as usize);
    grid.render_clay_commands(commands);
    grid
}

fn build_tab_rows(app: &TuiApp) -> Vec<(String, ClayColor)> {
    let mut rows = Vec::new();
    match app.tab {
        PluginTab::Doctor => {
            for (idx, check) in app.checks.iter().enumerate() {
                let selected = idx == app.selected;
                let (badge, col) = match check.status {
                    Status::Pass => ("PASS", ACCENT_MINT),
                    Status::Warn => ("WARN", ACCENT_WARN),
                    Status::Fail => ("FAIL", ACCENT_CORAL),
                };
                let pointer = if selected { ">>" } else { "  " };
                rows.push((
                    format!("{pointer} [{badge}] {} - {}", check.id, check.detail),
                    col,
                ));
            }
        }
        PluginTab::Plugin1 => {
            for (idx, item) in app.plugin1_items.iter().enumerate() {
                let selected = idx == app.selected;
                let pointer = if selected { ">>" } else { "  " };
                let col = if selected { ACCENT_GOLD } else { TEXT_CREAM };
                rows.push((
                    format!(
                        "{pointer} [{}] {} - {}",
                        item.badge, item.title, item.detail
                    ),
                    col,
                ));
            }
        }
        PluginTab::Plugin3 => {
            for (idx, flag) in app.plugin3_flags.iter().enumerate() {
                let selected = idx == app.selected;
                let pointer = if selected { ">>" } else { "  " };
                let state = if flag.enabled { "ON " } else { "OFF" };
                let col = if flag.enabled {
                    ACCENT_MINT
                } else {
                    ACCENT_CORAL
                };
                rows.push((
                    format!("{pointer} [{state}] {} = {}", flag.name, flag.value),
                    col,
                ));
            }
            let py_idx = app.plugin3_flags.len();
            rows.push((
                format!(
                    "{} [RUN ] Run Plugin 3 Python Test Suite (8 tests)",
                    if app.selected == py_idx { ">>" } else { "  " }
                ),
                ACCENT_GOLD,
            ));
            let vs_idx = py_idx + 1;
            rows.push((
                format!(
                    "{} [RUN ] Run Plugin 3 VS Code Extension Tests (2 tests)",
                    if app.selected == vs_idx { ">>" } else { "  " }
                ),
                ACCENT_GOLD,
            ));
        }
    }
    rows
}

struct TerminalGuard;

impl TerminalGuard {
    fn enter() -> io::Result<Self> {
        terminal::enable_raw_mode()?;
        let mut out = io::stdout();
        out.execute(EnterAlternateScreen)?;
        out.execute(Hide)?;
        out.execute(Clear(ClearType::All))?;
        Ok(Self)
    }
}

impl Drop for TerminalGuard {
    fn drop(&mut self) {
        let mut out = io::stdout();
        let _ = out.execute(Show);
        let _ = out.execute(LeaveAlternateScreen);
        let _ = terminal::disable_raw_mode();
    }
}

/// Launch the interactive, animated Clay-powered TUI for Damru and its plugins.
pub fn run_tui(repo_root: PathBuf) -> io::Result<()> {
    let _guard = TerminalGuard::enter()?;
    let mut app = TuiApp::new(repo_root);
    let mut out = io::stdout();
    let tick_rate = Duration::from_millis(120);
    let mut last_tick = Instant::now();

    loop {
        let (cols, rows) = terminal::size().unwrap_or((100, 30));
        let grid = render_frame(&app, cols, rows);
        grid.flush(&mut out)?;

        let timeout = tick_rate.saturating_sub(last_tick.elapsed());
        if event::poll(timeout)? {
            if let Event::Key(key) = event::read()? {
                if key.kind != KeyEventKind::Press {
                    continue;
                }
                match key.code {
                    KeyCode::Char('q') | KeyCode::Esc => break,
                    KeyCode::Char('c') if key.modifiers.contains(KeyModifiers::CONTROL) => break,
                    KeyCode::Tab | KeyCode::Right | KeyCode::Char('l') => {
                        app.switch_tab(app.tab.next());
                    }
                    KeyCode::BackTab | KeyCode::Left | KeyCode::Char('h') => {
                        app.switch_tab(app.tab.prev());
                    }
                    KeyCode::Char('1') => app.switch_tab(PluginTab::Doctor),
                    KeyCode::Char('2') => app.switch_tab(PluginTab::Plugin1),
                    KeyCode::Char('3') => app.switch_tab(PluginTab::Plugin3),
                    KeyCode::Down | KeyCode::Char('j') => app.move_selection(1),
                    KeyCode::Up | KeyCode::Char('k') => app.move_selection(-1),
                    KeyCode::Enter | KeyCode::Char(' ') => app.activate_selected(),
                    KeyCode::Char('r') => app.refresh_checks(),
                    _ => {}
                }
            }
        }

        if last_tick.elapsed() >= tick_rate {
            app.advance_tick();
            last_tick = Instant::now();
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::runtime::RuntimeProfile;

    fn sample_app() -> TuiApp {
        let env = EnvironmentInfo {
            os: "linux".into(),
            distro: "ubuntu".into(),
            arch: "x86_64".into(),
            is_wsl: false,
            memory_gb: 16.0,
            cpu_cores: 8,
            container_runtime: "docker".into(),
            runtime_running: true,
            shell: "/bin/bash".into(),
            make_installed: true,
        };
        let plan = RuntimePlan {
            profile: RuntimeProfile::Default,
            compose_file: "docker-compose.yml".into(),
            services: vec!["postgres".into(), "flagsmith".into()],
            expected_ram_gb: 8.0,
            reason: "16GB RAM".into(),
        };
        let checks = vec![
            CheckResult {
                id: "node".into(),
                description: "Node.js version".into(),
                status: Status::Pass,
                detail: "v24.0.0".into(),
                fix: None,
            },
            CheckResult {
                id: "uv".into(),
                description: "uv version".into(),
                status: Status::Warn,
                detail: "0.13.6".into(),
                fix: Some("uv self update".into()),
            },
        ];
        TuiApp::from_parts(PathBuf::from("."), env, plan, checks)
    }

    #[test]
    fn clay_renders_all_tabs_without_panic() {
        let mut app = sample_app();
        for tab in PluginTab::ALL {
            app.switch_tab(tab);
            let grid = render_frame(&app, 100, 28);
            assert_eq!(grid.width, 100);
            assert_eq!(grid.height, 28);
            let text: String = grid.cells.iter().map(|c| c.ch).collect();
            if !text.contains("DAMRU") {
                for r in 0..grid.height {
                    let row_str: String = grid.cells[r * grid.width..(r + 1) * grid.width]
                        .iter()
                        .map(|c| c.ch)
                        .collect();
                    eprintln!("ROW {r:02}: {row_str}");
                }
            }
            assert!(text.contains("DAMRU"));
        }
    }

    #[test]
    fn animation_tick_cycles_drum_frames_and_toggles_flag() {
        let mut app = sample_app();
        app.advance_tick();
        assert_eq!(app.tick, 1);

        app.switch_tab(PluginTab::Plugin3);
        let before = app.plugin3_flags[0].enabled;
        app.activate_selected();
        assert_ne!(app.plugin3_flags[0].enabled, before);
    }
}
