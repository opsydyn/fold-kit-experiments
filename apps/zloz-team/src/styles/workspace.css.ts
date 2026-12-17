import { assignVars, createGlobalThemeContract, globalStyle } from '@vanilla-extract/css';

const theme = createGlobalThemeContract({
  paper: 'team-paper',
  panel: 'team-panel',
  raised: 'team-raised',
  ink: 'team-ink',
  muted: 'team-muted',
  rule: 'team-rule',
  accent: 'team-accent',
  c4: 'team-c4',
  ddd: 'team-ddd',
  edge: 'team-edge',
  controlInk: 'team-control-ink',
  inputPort: 'team-input-port',
  outputPort: 'team-output-port',
  danger: 'team-danger',
  grid: 'team-grid',
  controlRule: 'team-control-rule',
});
const light = {
  paper: '#f4f5f1',
  panel: '#ffffff',
  raised: '#e7ece7',
  ink: '#192c28',
  muted: '#53655f',
  rule: '#b8c5bc',
  accent: '#24694f',
  c4: '#236b58',
  ddd: '#8a4a15',
  edge: '#63746e',
  controlInk: '#ffffff',
  inputPort: '#1b6b62',
  outputPort: '#285e99',
  danger: '#b33242',
  grid: '#b5c2b7',
  controlRule: '#7a8d84',
};
const dark: typeof light = {
  paper: '#0b1110',
  panel: '#141d1a',
  raised: '#1d2b25',
  ink: '#e7eee8',
  muted: '#a0b4a9',
  rule: '#344a40',
  accent: '#92d6b4',
  c4: '#89c3c5',
  ddd: '#e9b76e',
  edge: '#a5b7b0',
  controlInk: '#0d1b16',
  inputPort: '#8ed9c8',
  outputPort: '#9cbcf9',
  danger: '#ff9aab',
  grid: '#344a40',
  controlRule: '#688177',
};
const mono = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const cut = 'polygon(0 6px, 6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%)';
globalStyle(':root', {
  vars: {
    ...assignVars(theme, light),
    '--paper': theme.paper,
    '--panel': theme.panel,
    '--raised': theme.raised,
    '--ink': theme.ink,
    '--muted': theme.muted,
    '--rule': theme.rule,
    '--accent': theme.accent,
    '--c4': theme.c4,
    '--ddd': theme.ddd,
    '--edge': theme.edge,
    '--control-ink': theme.controlInk,
    '--input-port': theme.inputPort,
    '--output-port': theme.outputPort,
    '--danger': theme.danger,
  },
  colorScheme: 'light',
  fontFamily: 'system-ui, sans-serif',
});
globalStyle(
  ':root[data-team-theme="dark"]:not(:has([data-team-theme-preference])), :root:has([data-team-theme-preference="dark"])',
  {
    vars: assignVars(theme, dark),
    colorScheme: 'dark',
  },
);
globalStyle(
  ':root[data-team-theme="system"]:not(:has([data-team-theme-preference])), :root:has([data-team-theme-preference="system"])',
  {
    '@media': {
      '(prefers-color-scheme: dark)': { vars: assignVars(theme, dark), colorScheme: 'dark' },
    },
  },
);
globalStyle('*', { boxSizing: 'border-box' });
globalStyle('html, body', {
  margin: 0,
  minHeight: '100%',
  background: theme.paper,
  color: theme.ink,
});
globalStyle('body', { fontSize: 15, lineHeight: 1.55 });
globalStyle('a', { color: theme.accent, textUnderlineOffset: 4 });
globalStyle('button, input, select, textarea', {
  font: 'inherit',
  color: theme.ink,
  maxWidth: '100%',
});
globalStyle('button, .button-link', {
  minHeight: 44,
  padding: '10px 15px',
  border: `1px solid ${theme.controlRule}`,
  borderRadius: 2,
  background: theme.panel,
  color: theme.ink,
  fontFamily: mono,
  fontSize: 12,
  fontWeight: 600,
  letterSpacing: '.015em',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
});
globalStyle(
  'button:hover:not(:disabled,[aria-disabled="true"]):where(:not([data-flow-port], [data-flow-handle], [data-flow-resize])), .button-link:hover',
  {
    background: theme.raised,
    borderColor: theme.accent,
  },
);
globalStyle('button:disabled, .shared-editor button[aria-disabled="true"]', {
  opacity: 0.48,
  cursor: 'not-allowed',
});
globalStyle(
  'a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible, [tabindex="0"]:focus-visible',
  { outline: `3px solid ${theme.accent}`, outlineOffset: 3 },
);
globalStyle('input, select, textarea', {
  width: '100%',
  minWidth: 0,
  padding: '10px 12px',
  background: theme.paper,
  border: `1px solid ${theme.controlRule}`,
  borderRadius: 2,
});
globalStyle('label', { display: 'grid', gap: 7, minWidth: 0, color: theme.muted, fontSize: 13 });
globalStyle('p', { color: theme.muted });
globalStyle('h1', {
  fontSize: 'clamp(26px, 3vw, 40px)',
  letterSpacing: '-.035em',
  lineHeight: 1.16,
  overflowWrap: 'anywhere',
  margin: '16px 0 20px',
});
globalStyle('h2', { fontSize: 20, lineHeight: 1.3 });
globalStyle('section', { marginTop: 32, paddingTop: 20, borderTop: `1px solid ${theme.rule}` });
globalStyle('.site-header', {
  minHeight: 84,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 20,
  padding: '16px 32px',
  borderBottom: `1px solid ${theme.rule}`,
  background: theme.panel,
});
globalStyle('.brand', {
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  color: theme.ink,
  textDecoration: 'none',
});
globalStyle('.brand-mark', {
  width: 36,
  height: 36,
  flexShrink: 0,
});
globalStyle('.brand-mark svg', {
  display: 'block',
  width: '100%',
  height: '100%',
});
globalStyle('.brand strong', {
  fontFamily: mono,
  fontSize: 16,
  fontWeight: 700,
});
globalStyle('.brand small', {
  display: 'block',
  fontFamily: mono,
  fontSize: 10,
  letterSpacing: '.13em',
  textTransform: 'uppercase',
  color: theme.muted,
});
globalStyle('.theme-controls', {
  display: 'flex',
  gap: 2,
  border: `1px solid ${theme.rule}`,
  padding: 3,
  background: theme.paper,
});
globalStyle('.theme-controls button', {
  padding: '8px 10px',
  minHeight: 36,
  fontSize: 11,
  borderColor: 'transparent',
  background: 'transparent',
});
globalStyle('.theme-controls button[aria-pressed="true"]', {
  background: theme.panel,
  borderColor: theme.accent,
  color: theme.accent,
});
globalStyle('.theme-notice', {
  display: 'block',
  color: theme.muted,
  fontSize: 11,
  maxWidth: 280,
  marginTop: 6,
});
globalStyle('.page-content', { maxWidth: 720, margin: '9vh auto', padding: '0 28px 64px' });
globalStyle('.page-content.wide', { maxWidth: 1160, marginTop: 36 });
globalStyle('.board-page', {
  gridTemplateColumns: 'minmax(0, 1fr)',
  height: '100dvh',
  overflow: 'hidden',
  display: 'grid',
  gridTemplateRows: 'auto minmax(0, 1fr)',
});

globalStyle('.board-page .brand small', { display: 'none' });
globalStyle('.board-page .brand-mark', { width: 26, height: 26 });
globalStyle('.board-title', { flex: '1 1 0', minWidth: 0 });
globalStyle('.board-title h1', {
  fontSize: 'clamp(15px, 2vw, 23px)',
  margin: '2px 0 0',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
globalStyle('.board-content, .board-content astro-island', { minWidth: 0, minHeight: 0 });
globalStyle('.board-content > astro-island > [data-effect-ui-root]', { display: 'contents' });
globalStyle('.board-content', { display: 'grid', gridTemplateRows: 'minmax(0, 1fr)' });
globalStyle('nav[aria-label="Diagram"], nav[aria-label="Workspace"]', {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 20,
  fontFamily: mono,
  fontSize: 11,
  letterSpacing: '.035em',
});
globalStyle('.invite-form, .member-form', {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 14,
  alignItems: 'end',
});
globalStyle('.invite-form label, .member-form label', { flex: '1 1 220px' });
globalStyle('.invite-form .agent-propose', {
  display: 'flex',
  alignItems: 'center',
  cursor: 'pointer',
  minHeight: 44,
});
globalStyle('.agent-propose input', { width: 'auto', accentColor: theme.accent });
globalStyle('.entries', { listStyle: 'none', margin: 0, padding: 0 });
globalStyle('.entries li', {
  padding: '16px 0 24px',
  borderBottom: `1px solid ${theme.rule}`,
  overflowWrap: 'anywhere',
});
globalStyle('.entries form', { marginTop: 16 });
globalStyle('.error, [role="alert"]', {
  padding: '10px 14px',
  border: `1px solid ${theme.danger}`,
  color: theme.ink,
  background: `color-mix(in srgb, ${theme.danger} 6%, ${theme.panel})`,
});
globalStyle('.shared-editor', {
  vars: { '--emphasis': theme.c4, '--tools-width': '0px', '--inspector-width': '0px' },
  position: 'relative',
  width: '100%',
  height: '100%',
  display: 'grid',
  gridTemplateColumns: 'var(--tools-width) minmax(0, 1fr) var(--inspector-width)',
  gridTemplateRows: 'auto minmax(0, 1fr)',
  gridTemplateAreas: '"toolbar toolbar toolbar" "tools canvas inspector"',
  '@media': {
    '(max-width: 1080px)': {
      gridTemplateColumns: 'minmax(0, 1fr)',
      gridTemplateAreas: '"toolbar" "canvas"',
    },
  },
});

globalStyle('.shared-editor[data-inspector-open="true"]', {
  vars: { '--inspector-width': '290px' },
});
globalStyle('.shared-editor[data-inspector-open="true"][data-inspector-mode="coupling"]', {
  vars: { '--inspector-width': '420px' },
});
globalStyle('.shared-editor[data-canvas-emphasis="event-storming"]', {
  vars: { '--emphasis': theme.ddd },
});
globalStyle('.workshop-hotspot', {
  position: 'relative',
  display: 'inline-block',
  width: 'fit-content',
  padding: '2px 7px',
  border: '1px solid currentColor',
  borderRadius: 20,
  color: theme.danger,
  fontSize: '0.75rem',
  lineHeight: 1.2,
});
globalStyle('.workshop-hotspot[data-hotspot-status="resolved"]', { color: theme.accent });
globalStyle('.workshop-hotspot-flare', {
  position: 'absolute',
  inset: -1,
  border: '2px solid currentColor',
  borderRadius: 'inherit',
  opacity: 0,
  pointerEvents: 'none',
});
globalStyle('.shared-editor[data-canvas-emphasis="ddd"]', { vars: { '--emphasis': theme.ddd } });
globalStyle('.shared-editor[data-canvas-emphasis="neutral"]', {
  vars: { '--emphasis': theme.muted },
});
globalStyle('.editor-inspector', {
  margin: 0,
  padding: 16,
  background: theme.panel,
  border: `1px solid ${theme.rule}`,
  minWidth: 0,
  minHeight: 0,
  '@media': {
    '(max-width: 1080px)': {
      zIndex: 3,
      position: 'absolute',
      gridArea: 'canvas',
      top: 0,
      bottom: 0,
      width: 'min(86vw, 330px)',
      boxShadow: '0 8px 28px #0005',
    },
  },
});
globalStyle('.tool-rail[hidden], .editor-inspector[hidden]', { display: 'none' });
globalStyle('.editor-inspector', {
  gridArea: 'inspector',
  display: 'grid',
  gridTemplateRows: 'auto minmax(0, 1fr)',
  paddingBottom: 0,
  '@media': { '(max-width: 1080px)': { gridArea: 'canvas', right: 0 } },
});
globalStyle('[data-inspector-mode="coupling"] .editor-inspector', {
  '@media': { '(max-width: 1080px)': { width: 'min(100%, 420px)' } },
});
globalStyle('.shared-editor[data-inspector-open="true"][data-inspector-mode="evolution"]', {
  vars: { '--inspector-width': '390px' },
});
globalStyle('.shared-editor[data-inspector-mode="evolution"] .editor-inspector', {
  '@media': { '(max-width: 1080px)': { width: 'min(100%, 390px)' } },
});
globalStyle('.board-evolution', { margin: 0, border: 0, padding: '8px 0', fontSize: 13 });
globalStyle('.board-evolution .evolution-window', { fontWeight: 600, color: theme.ink });
globalStyle('.board-evolution .chart-frame', { height: 'auto' });
globalStyle('.board-evolution .chart-data-table', {
  width: '100%',
  marginTop: 12,
  borderCollapse: 'collapse',
  textAlign: 'left',
});
globalStyle('.board-evolution .chart-data-table caption', {
  marginBottom: 6,
  fontWeight: 600,
  textAlign: 'left',
});
globalStyle('.board-evolution .chart-data-table th, .board-evolution .chart-data-table td', {
  padding: '3px 6px',
  borderBottom: `1px solid ${theme.rule}`,
});
globalStyle('.inspector-content', {
  minHeight: 0,
  minWidth: 0,
  margin: '0 -12px',
  padding: '4px 12px 16px',
  overflow: 'auto',
  overscrollBehavior: 'contain',
});
globalStyle('.inspector-primary', {
  position: 'sticky',
  bottom: 0,
  zIndex: 1,
  background: theme.panel,
});
globalStyle('.inspector-content button.inspector-primary', {
  background: theme.panel,
  borderColor: theme.accent,
});
globalStyle('.rail-heading', {
  margin: '0 0 14px',
  fontFamily: mono,
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: '.14em',
  textTransform: 'uppercase',
  color: theme.muted,
});
globalStyle('.editor-actions', { display: 'grid', gap: 8 });
globalStyle('.editor-actions button', {
  justifyContent: 'flex-start',
  width: '100%',
  textAlign: 'left',
  whiteSpace: 'normal',
});
globalStyle('.editor-primary-actions', { display: 'flex', gap: 6 });
globalStyle('.editor-primary-actions button:first-child', { flex: 1, minWidth: 0 });
globalStyle('.editor-primary-actions button + button', { width: 'auto', whiteSpace: 'nowrap' });
globalStyle('.editor-primary-actions button:first-child', {
  background: theme.accent,
  color: theme.controlInk,
  borderColor: theme.accent,
});
globalStyle('.tool-divider', { height: 1, background: theme.rule, margin: '18px 0' });
globalStyle('.canvas-mode', { marginTop: 18 });
globalStyle('.canvas-mode select', {
  fontFamily: mono,
  fontSize: 12,
  borderColor: 'var(--emphasis)',
});
globalStyle('.mode-note', { fontSize: 11, lineHeight: 1.5, margin: '10px 0 0' });
globalStyle('.role-label', {
  fontFamily: mono,
  textTransform: 'uppercase',
  fontSize: 10,
  letterSpacing: '.08em',
  color: theme.muted,
  paddingTop: 16,
  borderTop: `1px solid ${theme.rule}`,
  marginTop: 18,
});
globalStyle('.canvas-column', {
  display: 'flex',
  flexDirection: 'column',
  gridArea: 'canvas',
  minWidth: 0,
  minHeight: 0,
  position: 'relative',
});
globalStyle('.canvas-toolbar', {
  gridArea: 'toolbar',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: '4px 12px',
  padding: '4px 8px',
  border: `1px solid ${theme.rule}`,
  background: theme.panel,
});
globalStyle('.board-controls, .board-session, .board-navigation', {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 6,
  minWidth: 0,
});
globalStyle('.board-controls button, .board-session button, .board-navigation button', {
  minHeight: 36,
  padding: '5px 8px',
  fontSize: 11,
});
globalStyle(
  '.board-controls button[aria-expanded="true"], #board-overview-toggle[aria-expanded="true"]',
  {
    color: theme.accent,
    borderColor: theme.accent,
  },
);
globalStyle('.board-session', { gap: 10 });
globalStyle('.board-canvas', {
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  minHeight: 0,
  flex: '1 1 0',
});
globalStyle('.board-canvas > .zloz-ui-surface, .rewind-canvas > .zloz-ui-surface', {
  flex: '1 1 0',
  minHeight: 0,
  height: 'auto',
});
globalStyle('.board-viewport-controls', {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
});

globalStyle('.board-canvas > [data-flow-status]', {
  padding: '0 8px',
  fontSize: 11,
  color: theme.muted,
  background: theme.panel,
});
globalStyle('.board-popover summary', {
  minHeight: 36,
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '5px 8px',
  border: `1px solid ${theme.rule}`,
  background: theme.panel,
  fontFamily: mono,
  fontSize: 11,
  cursor: 'pointer',
});
globalStyle('.board-popover summary::before', { content: '"▸"', color: theme.accent });
globalStyle('.board-popover[open] summary::before', { content: '"▾"' });
globalStyle('.board-popover summary:focus-visible', {
  outline: `2px solid ${theme.accent}`,
  outlineOffset: 2,
});
globalStyle('.board-popover-content', {
  position: 'absolute',
  zIndex: 2,
  insetInlineStart: 8,
  bottom: 'calc(100% + 4px)',
  width: 'min(calc(100% - 16px), 440px)',
  maxHeight: 'min(35dvh, 280px)',
  overflow: 'auto',
  overscrollBehavior: 'contain',
  padding: 12,
  background: theme.panel,
  border: `1px solid ${theme.rule}`,
  boxShadow: '0 8px 28px #0005',
});
globalStyle('.board-popover-content .shared-connections', { marginTop: 0 });
globalStyle('.board-popover-content.board-overview', {
  insetInlineStart: 'auto',
  insetInlineEnd: 8,
  width: 'min(calc(100% - 16px), 248px)',
  padding: 8,
});
globalStyle('.board-presence', { position: 'relative' });
globalStyle('.board-presence .board-popover-content', {
  zIndex: 5,
  top: '100%',
  bottom: 'auto',
  right: 0,
  left: 'auto',
  width: 'min(75vw, 265px)',
});
globalStyle('.board-skip:not(:focus)', {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
});
globalStyle('.board-find', {
  position: 'absolute',
  gridColumn: '1 / -1',
  gridRow: '2 / 3',
  top: 6,
  zIndex: 4,
  justifySelf: 'center',
  width: 'min(calc(100% - 16px), 500px)',
  maxHeight: 'calc(100% - 12px)',
  overflow: 'auto',
  overscrollBehavior: 'contain',
  padding: 12,
  background: theme.panel,
  border: `1px solid ${theme.controlRule}`,
  boxShadow: '0 8px 28px #0005',
});
globalStyle('.board-find > p', { margin: '8px 0', fontSize: 12 });
globalStyle('.mermaid-launcher, .svg-launcher, .layout-launcher', { width: '100%', marginTop: 8 });
globalStyle('.board-layout-preview', {
  position: 'absolute',
  zIndex: 2,
  top: 8,
  right: 8,
  width: 'min(100% - 16px, 310px)',
  padding: 10,
  background: theme.panel,
  border: `1px solid ${theme.controlRule}`,
  boxShadow: '0 8px 28px #0005',
});
globalStyle('.board-layout-preview p', { margin: '0 0 8px', fontSize: 13 });
globalStyle('.layout-preview-actions', { display: 'flex', flexWrap: 'wrap', gap: 8 });
globalStyle('.layout-ghost', {
  padding: 8,
  color: theme.ink,
  border: `2px dashed ${theme.accent}`,
  background: `color-mix(in srgb, ${theme.panel} 70%, ${theme.accent} 30%)`,
  fontFamily: mono,
  fontSize: 12,
  overflow: 'hidden',
  overflowWrap: 'anywhere',
});
globalStyle('.layout-ghost-group', {
  background: `color-mix(in srgb, transparent 84%, ${theme.accent})`,
});
globalStyle('.board-mermaid, .board-svg, .board-import', {
  position: 'absolute',
  gridColumn: '1 / -1',
  gridRow: '2 / 3',
  top: 6,
  zIndex: 4,
  justifySelf: 'center',
  display: 'grid',
  gridTemplateRows: 'auto minmax(0, 1fr) auto',
  width: 'min(calc(100% - 16px), 660px)',
  height: 'min(570px, calc(100% - 12px))',
  background: theme.panel,
  border: `1px solid ${theme.controlRule}`,
  boxShadow: '0 8px 28px #0005',
});
globalStyle('.board-import', { gridTemplateRows: 'auto minmax(0, 1fr)' });
globalStyle('.board-import > header', {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  padding: '8px 12px',
  borderBottom: `1px solid ${theme.rule}`,
});
globalStyle('.board-import > header h2', { margin: 0 });
globalStyle('.board-import-content', { padding: 12, overflowY: 'auto' });
globalStyle('.board-svg', { gridTemplateRows: 'auto minmax(0, 1fr)' });
globalStyle('.board-svg > [data-zloz-svg-review]', {
  minHeight: 0,
  gridTemplateRows: 'minmax(0, 1fr) auto',
});
globalStyle('.svg-review-settings', {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: 8,
  margin: '8px 0 12px',
});
globalStyle('.svg-review-footer', {
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 8,
});
globalStyle('.svg-review-footer p', { flexBasis: '100%' });
globalStyle('.svg-review-footer label', { display: 'flex', alignItems: 'center' });
globalStyle('.svg-review-footer input', { width: 'auto' });
globalStyle('.mermaid-review-header, .mermaid-review-footer', {
  padding: '10px 14px',
  background: theme.raised,
});
globalStyle('.mermaid-review-header', {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 6,
  borderBottom: `1px solid ${theme.rule}`,
});
globalStyle('.mermaid-review-header h2, .mermaid-review-header p, .mermaid-review-footer p', {
  margin: 0,
});
globalStyle('.mermaid-review-body', {
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  padding: '2px 14px 12px',
  overflowWrap: 'anywhere',
});
globalStyle('.mermaid-review-body pre', {
  padding: 12,
  background: theme.paper,
  border: `1px solid ${theme.rule}`,
  whiteSpace: 'pre-wrap',
  fontSize: 12,
});
globalStyle('.mermaid-review-footer', { borderTop: `1px solid ${theme.rule}` });
globalStyle('.mermaid-consent, .mermaid-download-actions', {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
});
globalStyle('.mermaid-consent input', { width: 'auto' });
globalStyle('.mermaid-download-actions', { flexWrap: 'wrap', marginTop: 6 });
globalStyle('.find-controls', {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  alignItems: 'end',
  gap: 8,
});
globalStyle('.find-results', {
  padding: 0,
  margin: 0,
  listStyle: 'none',
  display: 'grid',
  gap: 4,
});
globalStyle('.find-results button', { width: '100%', textAlign: 'left', overflowWrap: 'anywhere' });
globalStyle('.mode-badge', {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  color: 'var(--emphasis)',
  fontFamily: mono,
  fontSize: 11,
  letterSpacing: '.08em',
  textTransform: 'uppercase',
  fontWeight: 700,
});
globalStyle('[data-save-status]', {
  fontSize: 12,
  fontWeight: 600,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 7,
});
globalStyle('[data-save-status]::before', {
  content: '""',
  width: 6,
  height: 6,
  borderRadius: '50%',
  background: theme.accent,
});
globalStyle(
  '[data-save-status="Move conflict"]::before, [data-save-status="Move rejected"]::before',
  {
    background: theme.danger,
  },
);
globalStyle('.canvas-alerts:not(:empty)', {
  position: 'absolute',
  top: 8,
  left: 8,
  zIndex: 1,
  maxWidth: 'calc(100% - 16px)',
  padding: '0 8px',
  fontSize: 13,
  background: theme.panel,
  border: `1px solid ${theme.rule}`,
});
globalStyle('.canvas-alerts p', { margin: '4px 0' });
globalStyle('.shared-editor [data-flow-surface]', {
  backgroundImage: `radial-gradient(ellipse at 50% 50%, color-mix(in srgb, var(--emphasis) 13%, transparent), transparent 70%), linear-gradient(color-mix(in srgb, ${theme.grid} 45%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, ${theme.grid} 45%, transparent) 1px, transparent 1px)`,
  backgroundSize: '100% 100%, 24px 24px, 24px 24px',
});
globalStyle('.shared-editor [data-flow-help]', {
  fontSize: 11,
  color: theme.muted,
});
globalStyle('.shared-editor .shared-node', {
  position: 'absolute',
  width: '100%',
  padding: 12,
  border: `1px solid ${theme.controlRule}`,
  borderRadius: 0,
  background: theme.panel,
  overflow: 'visible',
});
globalStyle('.shared-editor .shared-node[data-architecture="c4"]', {
  borderColor: theme.c4,
  borderWidth: 2,
});
globalStyle('.shared-editor .shared-node[data-architecture="ddd"]', { borderColor: theme.ddd });
globalStyle('.shared-editor .shared-node.is-selected', {
  borderColor: theme.accent,
  outline: `2px solid ${theme.accent}`,
  outlineOffset: 2,
});
globalStyle('.shared-editor .shared-node-title', {
  width: '100%',
  height: '100%',
  padding: 0,
  background: 'transparent',
  color: theme.ink,
  border: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  justifyContent: 'center',
  gap: 5,
  touchAction: 'none',
  overflowWrap: 'anywhere',
  font: '600 15px/1.25 system-ui',
  textAlign: 'left',
  letterSpacing: 0,
});
globalStyle('.shared-editor .shared-node-title:focus-visible', {
  outline: '2px solid currentColor',
  outlineOffset: 3,
});
globalStyle('.shared-node-copy', { display: 'contents' });
globalStyle('.node-name', { display: 'flex', alignItems: 'center', gap: 10, width: '100%' });
globalStyle('.node-name .team-icon', { flexShrink: 0, color: theme.accent });
globalStyle('.node-type', {
  color: theme.muted,
  font: '500 12px/1.25 system-ui',
  letterSpacing: 0,
  paddingLeft: 30,
});
globalStyle('.team-icon', { display: 'block', flexShrink: 0 });
globalStyle('.team-uploaded-icon', { objectFit: 'contain' });
globalStyle('.shared-editor .zloz-ui-width-resize', {
  left: 'auto',
  top: 'auto',
  transform: 'none',
  touchAction: 'none',
  position: 'absolute',
  right: -8,
  bottom: -8,
  border: 'none',
  padding: 0,
  width: 24,
  height: 24,
  minHeight: 24,
  display: 'grid',
  placeItems: 'center',
  cursor: 'ew-resize',
  userSelect: 'none',
  color: theme.panel,
  background: theme.ink,
  borderRadius: 3,
});
globalStyle('.shared-editor .shared-node-port', {
  position: 'absolute',
  transform: 'translate(-50%, -50%)',
  right: 'auto',
  bottom: 'auto',
  pointerEvents: 'auto',
  zIndex: 1,
  width: 24,
  height: 24,
  minHeight: 24,
  padding: 0,
  borderRadius: '50%',
  border: `2px solid ${theme.panel}`,
  boxShadow: 'none',
  color: theme.controlInk,
  cursor: 'crosshair',
  background: theme.inputPort,
});
globalStyle('.shared-editor .shared-node-port[data-flow-port-kind="output"]', {
  background: theme.outputPort,
});
globalStyle('.shared-editor .shared-node-port.is-target', {
  border: `3px solid ${theme.ink}`,
  boxShadow: `0 0 0 3px ${theme.inputPort}`,
});
globalStyle('.shared-connections', { display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 });
globalStyle('.shared-editor .shared-connection', {
  maxWidth: '100%',
  whiteSpace: 'normal',
  overflowWrap: 'anywhere',
  padding: '6px 9px',
  minHeight: 32,
  fontSize: 10,
});
globalStyle('.editor-inspector input', { marginBottom: 10 });
globalStyle('.editor-inspector button', { width: '100%', marginBottom: 8 });
globalStyle('.inspector-hint', { fontSize: 12, marginBottom: 24 });
globalStyle('.inspector-mode', { marginBottom: 8 });
globalStyle('.coupling-map', { fontSize: 13, overflowWrap: 'anywhere', minWidth: 0 });
globalStyle('.coupling-map h2', { fontFamily: mono, fontSize: 16, lineHeight: 1.5 });
globalStyle('.coupling-map h3', { fontFamily: mono, fontSize: 12, margin: '20px 0 8px' });
globalStyle('.coupling-map p', { margin: '8px 0' });
globalStyle('.coupling-context', {
  display: 'grid',
  gap: 6,
  margin: '8px 0',
  padding: '6px 10px',
  border: `1px solid ${theme.controlRule}`,
  background: theme.raised,
});
globalStyle('.coupling-context dt', { fontSize: 11, color: theme.muted });
globalStyle('.coupling-context dd', {
  margin: 0,
  color: theme.ink,
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});
globalStyle('.coupling-comparability', { fontWeight: 600 });
globalStyle('.coupling-readiness', { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 });
globalStyle('.coupling-readiness div', {
  padding: 8,
  border: `1px solid ${theme.rule}`,
  background: theme.raised,
});
globalStyle('.coupling-readiness dt', { fontSize: 11, color: theme.muted });
globalStyle('.coupling-readiness dd', {
  margin: 0,
  fontFamily: mono,
  fontSize: 18,
  color: theme.ink,
});
globalStyle('.coupling-measure', { width: '100%', minWidth: 0 });
globalStyle('.coupling-orbit .chart-orbit-halo', { fillOpacity: 0.85, strokeOpacity: 1 });
globalStyle('.coupling-orbit', { width: 300, maxWidth: '100%', margin: '20px auto 12px' });
globalStyle('.coupling-orbit figcaption', { fontSize: 12, color: theme.muted, marginTop: 12 });
globalStyle('.coupling-orbit .chart-orbit-mark:focus-visible', {
  outline: `2px solid ${theme.accent}`,
  outlineOffset: 3,
});
globalStyle('.coupling-legend', {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  padding: 0,
  listStyle: 'none',
  gap: 8,
});
globalStyle('.coupling-category', { marginRight: 6 });
globalStyle('.coupling-note', { fontSize: 12 });
globalStyle('.coupling-table', {
  width: '100%',
  tableLayout: 'fixed',
  borderCollapse: 'collapse',
  marginTop: 20,
});
globalStyle('.coupling-table caption', {
  textAlign: 'left',
  color: theme.muted,
  paddingBottom: 10,
});
globalStyle('.coupling-table th, .coupling-table td', {
  borderTop: `1px solid ${theme.rule}`,
  padding: '12px 6px',
  textAlign: 'left',
  verticalAlign: 'top',
  overflowWrap: 'anywhere',
});
globalStyle('.coupling-table th:first-child', { width: '40%' });
globalStyle('.coupling-table tbody th', { fontWeight: 400 });
globalStyle('.coupling-map button', {
  minHeight: 44,
  minWidth: 0,
  whiteSpace: 'normal',
  overflowWrap: 'anywhere',
  fontSize: 12,
});
globalStyle('.coupling-table button', {
  padding: '8px 6px',
  background: theme.panel,
  color: theme.ink,
  border: `1px solid ${theme.controlRule}`,
});
globalStyle('.coupling-outcome', { fontWeight: 650, color: theme.ink });
globalStyle('.coupling-evidence summary', {
  cursor: 'pointer',
  minHeight: 44,
  padding: '10px 0',
  color: theme.accent,
});
globalStyle('.coupling-evidence dt', {
  fontWeight: 650,
  color: theme.ink,
  textTransform: 'capitalize',
});
globalStyle('.coupling-evidence dd', { margin: '0 0 10px', color: theme.muted });
globalStyle('.coupling-pages', {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
  gap: 8,
  alignItems: 'center',
  marginTop: 12,
});
globalStyle('.coupling-notice', {
  background: theme.raised,
  border: `1px solid ${theme.rule}`,
  padding: 12,
  overflowWrap: 'anywhere',
});
globalStyle('.coupling-announcement', { minHeight: '1.55em', color: theme.ink });
globalStyle('.board-facts', {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 8,
  marginTop: 20,
  paddingTop: 18,
  borderTop: `1px solid ${theme.rule}`,
});
globalStyle('.board-facts div', { border: `1px solid ${theme.rule}`, padding: 10 });
globalStyle('.board-facts strong', { display: 'block', fontFamily: mono, fontSize: 20 });
globalStyle('.board-facts span', {
  fontFamily: mono,
  fontSize: 9,
  textTransform: 'uppercase',
  letterSpacing: '.08em',
  color: theme.muted,
});
globalStyle('.presence', {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 8,
  fontSize: 11,
  color: theme.muted,
});
globalStyle('.presence span', {
  border: `1px solid ${theme.rule}`,
  padding: '4px 8px',
  background: theme.panel,
});
globalStyle('.peer-cursor', {
  color: theme.ink,
  background: theme.panel,
  padding: '2px 6px',
  border: `1px solid ${theme.accent}`,
  fontSize: 11,
});
globalStyle('.presence .presence-agent', {
  borderStyle: 'dashed',
  borderColor: theme.accent,
});
globalStyle('.agent-focus', {
  transform: 'translateY(-100%)',
  color: theme.ink,
  background: theme.panel,
  padding: '2px 6px',
  border: `1px dashed ${theme.accent}`,
  fontSize: 11,
  whiteSpace: 'nowrap',
  pointerEvents: 'none',
});
globalStyle('.shared-editor .shared-group', {
  padding: 0,
  pointerEvents: 'none',
  border: `2px dashed ${theme.muted}`,
  background: `color-mix(in srgb, ${theme.accent} 7%, ${theme.panel})`,
});
globalStyle('.shared-editor .shared-group-title', { padding: '4px 8px', pointerEvents: 'auto' });
globalStyle('.secondary', { color: theme.accent, background: theme.panel });
globalStyle('.site-header', {
  '@media': { '(max-width: 680px)': { padding: '12px 16px', gap: 10, flexWrap: 'wrap' } },
});
globalStyle('.page-content', {
  '@media': { '(max-width: 680px)': { paddingLeft: 16, paddingRight: 16, marginTop: 24 } },
});
globalStyle('.invite-form button, .member-form button', {
  '@media': { '(max-width: 600px)': { width: '100%' } },
});
globalStyle('*', { '@media': { '(prefers-reduced-motion: reduce)': { scrollBehavior: 'auto' } } });

globalStyle('.theme-controls button', { '@media': { '(max-width: 680px)': { minHeight: 44 } } });

globalStyle('.coupling-authoring', {
  borderTop: `1px solid ${theme.rule}`,
  marginTop: 20,
  paddingTop: 16,
  overflowWrap: 'anywhere',
});
globalStyle('.coupling-authoring fieldset', {
  minWidth: 0,
  border: `1px solid ${theme.rule}`,
  padding: 10,
  margin: '12px 0',
});
globalStyle('.coupling-authoring label', { display: 'grid', gap: 6, marginBottom: 10 });
globalStyle('.coupling-authoring textarea, .coupling-authoring select', {
  width: '100%',
  boxSizing: 'border-box',
  minWidth: 0,
});
globalStyle('.coupling-authoring textarea', { minHeight: 72, resize: 'vertical' });
globalStyle('.coupling-authoring p', { fontSize: 12, lineHeight: 1.55 });

globalStyle('.zloz-aggregate-view', { overflowWrap: 'anywhere', fontSize: 13 });
globalStyle('.zloz-aggregate-view h2', { fontFamily: mono, fontSize: 16 });
globalStyle('.zloz-aggregate-view h3', { fontSize: 13, margin: '20px 0 6px' });
globalStyle('.zloz-aggregate-view ul', { paddingInlineStart: 20 });

globalStyle('.opy-launcher', { width: '100%', marginBottom: 8, color: theme.outputPort });
globalStyle('.opy-inspector', {
  display: 'grid',
  minWidth: 0,
  gap: 10,
  marginTop: 10,
  padding: 12,
  clipPath: cut,
  border: `1px solid ${theme.rule}`,
  background: theme.paper,
});
globalStyle('.opy-header', {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  paddingBottom: 8,
  borderBottom: `1px solid ${theme.outputPort}`,
  color: theme.outputPort,
  fontFamily: mono,
});
globalStyle('.opy-header h2', { margin: 0, fontSize: 14 });
globalStyle('.opy-lens', {
  flex: '0 0 24px',
  height: 24,
  border: `1px solid ${theme.danger}`,
  borderRadius: '50%',
  boxShadow: `0 0 7px color-mix(in srgb, ${theme.danger} 35%, transparent)`,
  background: `radial-gradient(circle, ${theme.danger} 22%, ${theme.raised} 43%, transparent 45%)`,
});
globalStyle('.opy-composer, .opy-card', {
  display: 'grid',
  gap: 8,
  paddingTop: 8,
  borderTop: `1px solid ${theme.rule}`,
  overflowWrap: 'anywhere',
});
globalStyle('.opy-composer textarea', { minHeight: 66, resize: 'vertical' });
globalStyle('.opy-card h3, .opy-card p, .opy-card blockquote, .opy-composer > p', { margin: 0 });
globalStyle('.opy-status', { color: theme.accent, fontWeight: 700 });

globalStyle('.team-history', {
  display: 'grid',
  gridTemplateRows: 'minmax(0, 1fr) auto',
  height: '100%',
  minHeight: 0,
  minWidth: 0,
  margin: 0,
  padding: 0,
  border: 0,
});
globalStyle('.rewind-canvas', {
  display: 'flex',
  flexDirection: 'column',
  flex: '1 1 0',
  minHeight: 0,
  position: 'relative',
});
globalStyle('.rewind-navigation', {
  position: 'absolute',
  top: 8,
  right: 8,
  zIndex: 1,
  background: theme.panel,
  color: theme.ink,
  border: `1px solid ${theme.rule}`,
  padding: '4px 8px',
  maxWidth: 'min(22rem, 90%)',
  maxHeight: '75%',
  overflow: 'auto',
});
globalStyle('.team-history-controls', {
  minWidth: 0,
  padding: '6px clamp(6px, 1.5vw, 18px)',
  background: theme.panel,
  borderTop: `2px solid ${theme.controlRule}`,
  color: theme.ink,
  maxHeight: '45dvh',
  overflowY: 'auto',
  fontFamily: mono,
});
globalStyle('.rewind-readouts, .rewind-deck, .rewind-keys', {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  minWidth: 0,
});
globalStyle('.rewind-readouts', { fontSize: 12, flexWrap: 'wrap' });
globalStyle('.rewind-readouts strong', { color: theme.accent });
globalStyle('#history-back-live', { marginLeft: 'auto', padding: '4px 10px' });
globalStyle('.rewind-keys button', { minWidth: 36, minHeight: 36, padding: 4, fontFamily: mono });
globalStyle('.rewind-scale', { flex: '1 1 0', minWidth: 0 });
globalStyle('.rewind-scale input[type="range"]', {
  width: '100%',
  height: 30,
  margin: 0,
  padding: 0,
  border: 0,
  cursor: 'pointer',
  accentColor: theme.accent,
  background: `repeating-linear-gradient(90deg, ${theme.controlRule} 0 1px, transparent 1px calc(100% / var(--rewind-intervals))) center bottom / calc(100% - 16px) 7px no-repeat`,
});
globalStyle('.rewind-scale input[type="range"]', {
  '@media': { '(forced-colors: none)': { appearance: 'none' } },
});
for (const thumb of ['::-webkit-slider-thumb', '::-moz-range-thumb']) {
  globalStyle(`.rewind-scale input[type="range"]${thumb}`, {
    '@media': {
      '(forced-colors: none)': {
        appearance: 'none',
        height: 22,
        width: 12,
        borderRadius: 2,
        border: `1px solid ${theme.ink}`,
        background: theme.accent,
        boxShadow: `inset 2px 0 ${theme.panel}`,
      },
    },
  });
}
globalStyle('.rewind-scale input[type="range"]::-webkit-slider-runnable-track', {
  '@media': {
    '(forced-colors: none)': {
      background: `linear-gradient(${theme.rule}, ${theme.rule}) center / 100% 2px no-repeat`,
    },
  },
});
globalStyle('.rewind-scale input[type="range"]::-moz-range-track', {
  '@media': { '(forced-colors: none)': { background: theme.rule, height: 2 } },
});
globalStyle('.rewind-keys [role="status"]', {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
});
globalStyle('.rewind-range, .rewind-compare, .team-history-controls small', {
  fontFamily: mono,
  fontSize: 11,
  color: theme.muted,
});
globalStyle('.rewind-compare', { gap: 0 });
globalStyle('.rewind-compare select', { minHeight: 32, padding: 4 });
globalStyle('.rewind-diff', {
  position: 'fixed',
  inset: 'auto',
  left: 8,
  bottom: '6rem',
  margin: 0,
  padding: 10,
  maxHeight: '32dvh',
  maxWidth: 'calc(100vw - 16px)',
  overflow: 'auto',
  background: theme.panel,
  color: theme.ink,
  border: `1px solid ${theme.rule}`,
});
globalStyle('.rewind-deck', {
  '@media': {
    '(max-width: 640px)': { display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 4 },
  },
});
globalStyle('.rewind-scale', {
  '@media': { '(max-width: 640px)': { gridRow: 1, gridColumn: '1 / -1' } },
});
globalStyle('.rewind-keys button, #history-back-live', {
  '@media': { '(pointer: coarse)': { minWidth: 44, minHeight: 44 } },
});

globalStyle('.rewind-compare', {
  '@media': {
    '(max-width: 420px)': { gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 6 },
  },
});
globalStyle('.board-command-bar', {
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 2,
});
globalStyle('.board-command-bar button', {
  minHeight: 36,
  padding: '4px 8px',
  fontSize: 12,
});
globalStyle('.board-menu > button, #board-history-toggle', {
  background: 'transparent',
  borderColor: 'transparent',
});
globalStyle('.board-command-list', {
  position: 'fixed',
  inset: 'auto',
  '@supports': {
    '(top: anchor(bottom))': {
      top: 'anchor(bottom)',
      left: 'clamp(4px, anchor(left), calc(100vw - 14rem))',
    },
  },
  margin: 0,
  width: 'min(13.5rem, calc(100vw - 8px))',
  maxHeight: '60dvh',
  overflowY: 'auto',
  padding: 4,
  border: `1px solid ${theme.rule}`,
  background: theme.panel,
  color: theme.ink,
});
globalStyle('.board-command-list:popover-open', { display: 'grid', gap: 2 });
globalStyle('.board-command-list > button, .board-command-list > a', {
  textAlign: 'left',
  justifyContent: 'flex-start',
  padding: '6px 10px',
});

globalStyle('.workspace-settings', {
  position: 'fixed',
  inset: 'auto',
  margin: 0,
  top: '4rem',
  right: 8,
  width: 'min(21rem, calc(100vw - 16px))',
  maxHeight: 'calc(100dvh - 5rem)',
  overflowY: 'auto',
  padding: 16,
  background: theme.panel,
  color: theme.ink,
  border: `1px solid ${theme.rule}`,
});
globalStyle('.workspace-settings h2', { fontSize: 18, margin: 0 });
globalStyle('.preferences-title', {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
});
globalStyle('.preferences-entry svg', { width: 20, height: 20, fill: 'currentColor' });
globalStyle('.preferences-entry :is(button,select)', {
  borderRadius: 0,
  font: '500 14px/1.4 system-ui',
  minHeight: 44,
});
globalStyle('.preferences-title button, .preferences-entry > button', { width: 44, padding: 0 });
globalStyle('.workspace-settings p', { fontSize: 14, margin: '6px 0 16px' });
globalStyle('.workspace-settings :is(label,#theme-label)', { fontSize: 14, color: theme.ink });
globalStyle('.workspace-settings .theme-controls', { marginTop: -6 });
globalStyle('.workspace-settings .theme-controls button', {
  flex: '1 1 0',
  paddingInline: 2,
  minWidth: 0,
});
globalStyle('.workspace-settings button[aria-pressed="true"]', {
  fontWeight: 700,
  boxShadow: 'inset 0 -2px currentColor',
});
globalStyle('.workspace-settings [role="status"]', { fontSize: 14, overflowWrap: 'anywhere' });

globalStyle('.workspace-settings .theme-controller', { display: 'grid', gap: 12 });
globalStyle('.preferences-entry > button, .board-title nav button', {
  fontSize: 12,
  padding: '4px 8px',
});

globalStyle('[data-canvas-emphasis="event-storming"] .editor-primary-actions', {
  display: 'grid',
});
globalStyle('[data-canvas-emphasis="event-storming"] .editor-primary-actions button', {
  width: '100%',
  whiteSpace: 'normal',
});

globalStyle('.workshop-ghost', { color: theme.accent });
globalStyle('.workshop-ghost[data-zloz-history-node="removed"]', { color: theme.danger });
globalStyle('.workshop-ghost text', {
  fill: 'currentColor',
  stroke: theme.panel,
  strokeWidth: 3,
  paintOrder: 'stroke',
  fontFamily: mono,
  fontSize: 12,
});

globalStyle('.evolution-version-target', { fill: 'transparent', cursor: 'pointer' });
globalStyle('.evolution-version-target:hover', { fill: theme.accent, fillOpacity: 0.12 });

globalStyle('.workshop-journey', {
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  margin: 0,
  padding: 0,
  border: 0,
});
globalStyle('.workshop-journey > *', { flexShrink: 0 });
globalStyle('.workshop-journey .journey-trail', {
  flex: '1 1 auto',
  minHeight: '3rem',
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  padding: '4px',
});
globalStyle('.workshop-journey .journey-overview svg', {
  display: 'block',
  height: 'clamp(64px, 16dvh, 160px)',
});
globalStyle('.journey-overview', {
  margin: '0.75rem 0',
  padding: '0.5rem',
  border: `1px solid ${theme.rule}`,
  background: theme.raised,
  color: theme.ink,
});
globalStyle('.journey-overview figcaption', { fontWeight: 650, overflowWrap: 'anywhere' });
globalStyle('.journey-overview text', {
  paintOrder: 'stroke',
  stroke: theme.raised,
  strokeWidth: 3,
  strokeLinejoin: 'round',
});

// The board title and the editor live in separate islands. Reserve one strip for both
// on wide screens, then let the commands wrap below the title at high zoom.
const wideBoard = '(min-width: 1200px)';
const labelled = 'body:has([data-tool-labels="labelled"])';
globalStyle('.board-page .site-header', {
  minHeight: 0,
  display: 'flex',
  flexWrap: 'nowrap',
  padding: '4px 10px',
  gap: 6,
  '@media': {
    [wideBoard]: { position: 'absolute', zIndex: 5, width: '30%', height: 56, borderBottom: 0 },
  },
});
globalStyle('.board-page:has(.shared-editor)', {
  '@media': { [wideBoard]: { gridTemplateRows: 'minmax(0, 1fr)' } },
});
globalStyle('.board-page:not(:has(.shared-editor)) .site-header', {
  position: 'static',
  width: '100%',
});
globalStyle('.board-page .brand strong', { display: 'none' });
globalStyle('.board-identity, .board-identity nav[aria-label="Diagram"]', {
  display: 'flex',
  alignItems: 'center',
  gap: 3,
  flexWrap: 'nowrap',
  minWidth: 0,
});
globalStyle('.board-identity nav[aria-label="Diagram"]', { flexShrink: 0 });
globalStyle('.board-identity h1', { fontSize: 16, margin: 0, letterSpacing: '-.025em' });
globalStyle('.shared-editor .canvas-toolbar', {
  padding: '4px 8px',
  gap: 4,
  border: 0,
  borderBottom: `1px solid ${theme.rule}`,
  '@media': { [wideBoard]: { paddingInlineStart: '30%', minHeight: 56 } },
});
globalStyle('.board-controls, .board-session, .board-navigation, .board-viewport-controls', {
  gap: 2,
});
globalStyle('.board-session .canvas-mode', { margin: 0 });
globalStyle('.board-session .canvas-mode select', {
  fontFamily: 'inherit',
  fontSize: 13,
  fontWeight: 600,
  borderRadius: 9,
  padding: '5px 6px',
  minHeight: 40,
});
globalStyle('.board-session [data-save-status]', { fontSize: 12, paddingInline: 6 });
globalStyle('.board-menu > button', {
  fontFamily: 'inherit',
  fontSize: 13,
  letterSpacing: 0,
  minHeight: 40,
  borderRadius: 8,
});
globalStyle('.board-command-list', {
  borderRadius: 12,
  boxShadow: '0 10px 30px #0003',
  padding: 6,
});
globalStyle('.board-command-list > button, .board-command-list > a', {
  minHeight: 40,
  borderRadius: 7,
  fontFamily: 'inherit',
  fontSize: 14,
});
globalStyle('.board-command-list.command-palette', {
  inset: '10dvh auto auto 50%',
  transform: 'translateX(-50%)',
  width: 'min(460px,94vw)',
  maxHeight: '75dvh',
  padding: 12,
});
globalStyle('.command-palette input', { position: 'sticky', top: 0, borderRadius: 8, zIndex: 1 });
globalStyle('.command-palette span', { fontSize: 12, padding: 6, color: theme.muted });
const floatingTools = {
  position: 'absolute',
  zIndex: 2,
  padding: 5,
  background: theme.panel,
  border: `1px solid ${theme.rule}`,
  borderRadius: 15,
  boxShadow: '0 4px 18px #0002',
  display: 'flex',
  gap: 3,
  alignItems: 'center',
} as const;
globalStyle('.tool-rail', {
  ...floatingTools,
  gridArea: 'canvas',
  left: 12,
  top: '50%',
  transform: 'translateY(-50%)',
  flexDirection: 'column',
  maxHeight: 'calc(100% - 90px)',
  flexWrap: 'wrap',
  margin: 0,
  '@media': {
    '(max-width: 680px), (max-height: 550px)': {
      left: 6,
      top: 6,
      transform: 'none',
      flexDirection: 'row',
      maxWidth: 'calc(100% - 12px)',
      maxHeight: 'none',
    },
  },
});
globalStyle(
  '.tool-rail .editor-actions, .tool-rail .editor-primary-actions, .tool-rail .rail-edit-tools',
  { display: 'contents' },
);
globalStyle('.tool-rail .editor-primary-actions button:first-child', {
  flex: 'none',
  minWidth: 40,
});
globalStyle(
  '.tool-rail[data-minimal="true"] #ask-opy, .tool-rail[data-minimal="true"] #board-open-import',
  { display: 'none' },
);
globalStyle('.board-navigation', {
  ...floatingTools,
  bottom: 12,
  right: 12,
  maxWidth: 'calc(100% - 24px)',
  '@media': {
    '(max-width: 460px)': { right: 5, bottom: 5, maxWidth: 'calc(100% - 10px)', gap: 0 },
  },
});
globalStyle('.board-canvas > [data-flow-status]', {
  position: 'absolute',
  left: 12,
  bottom: 14,
  padding: '4px 9px',
  borderRadius: 8,
  maxWidth: 'calc(100% - 460px)',
  fontSize: 12,
  pointerEvents: 'none',
  '@media': { '(max-width: 680px)': { bottom: 108, maxWidth: '90%' } },
});
globalStyle('.board-navigation .board-popover-content', {
  insetInlineStart: 'auto',
  insetInlineEnd: 0,
  width: 'min(420px,90vw)',
  borderRadius: 12,
});
globalStyle('.board-navigation .board-overview', { width: 'min(248px,90vw)' });
globalStyle('.tool-rail .board-popover-content', {
  left: 'calc(100% + 8px)',
  top: 0,
  bottom: 'auto',
  width: 'min(300px,85vw)',
  maxHeight: '48dvh',
  borderRadius: 12,
  '@media': { '(max-width: 680px), (max-height: 550px)': { left: 0, top: 'calc(100% + 8px)' } },
});
globalStyle('.tool-rail .board-popover-content button', {
  width: '100%',
  justifyContent: 'flex-start',
  borderRadius: 8,
});
globalStyle('.shared-editor .board-popover summary::before', { display: 'none' });
const iconTargets =
  '.board-page .preferences-entry > button, .board-title .board-identity nav :is(button,a), .board-controls button, .board-navigation button, .shared-editor .board-popover summary, .tool-rail button[aria-label], .workshop-bar button, #board-history-toggle';
globalStyle(iconTargets, {
  position: 'relative',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 5,
  padding: 8,
  minHeight: 40,
  minWidth: 40,
  width: 'auto',
  borderRadius: 9,
  border: '1px solid transparent',
  textDecoration: 'none',
  fontFamily: 'inherit',
  fontSize: 13,
  letterSpacing: 0,
  '@media': { '(pointer: coarse)': { minHeight: 44, minWidth: 44 } },
});
globalStyle('.shared-editor button[hidden]', { display: 'none' });
globalStyle(
  '.board-controls button[aria-expanded="true"], .board-controls button[aria-pressed="true"], .shared-editor details[open] > summary, #board-overview-toggle[aria-expanded="true"]',
  { background: theme.raised, color: theme.accent, borderColor: theme.accent },
);
globalStyle('.shared-editor .tool-label', { display: 'none' });
globalStyle('.zoom-percent', {
  fontSize: 13,
  fontVariantNumeric: 'tabular-nums',
  minWidth: 44,
  textAlign: 'center',
  '@media': { '(max-width: 490px)': { display: 'none' } },
});
globalStyle('.shared-editor .board-viewport-controls button:first-child::after', {
  left: 0,
  right: 'auto',
});
globalStyle('.board-page .board-controls button:first-child::after', { left: 0, right: 'auto' });
globalStyle('.board-page .brand', { minWidth: 36, minHeight: 40, justifyContent: 'center' });
globalStyle('.board-page .board-session', {
  '@media': { '(max-width: 680px)': { display: 'contents' } },
});
globalStyle('.board-page .board-session .canvas-mode select', {
  '@media': { '(max-width:680px)': { width: 100 } },
});
globalStyle('.board-page .canvas-toolbar', {
  '@media': { '(max-width:680px)': { justifyContent: 'center', columnGap: 6 } },
});
globalStyle('.board-page .board-session .board-presence', {
  '@media': { '(max-width:680px)': { order: -1 } },
});
globalStyle('.board-page .board-command-bar', { '@media': { '(max-width:680px)': { order: -2 } } });
globalStyle('.board-page .board-command-bar .board-menu > button', {
  '@media': { '(max-width:680px)': { paddingInline: 5 } },
});
globalStyle('.board-page .board-controls', { '@media': { '(max-width:680px)': { gap: 0 } } });
globalStyle('.board-page .board-session [data-save-status]', {
  '@media': { '(max-width:680px)': { paddingInline: 0 } },
});

globalStyle(`${labelled} .shared-editor .tool-label`, { display: 'inline', whiteSpace: 'nowrap' });
globalStyle(`${labelled} .board-navigation`, { maxWidth: 'min(560px,95%)' });
globalStyle(`${labelled} .tool-rail`, { alignItems: 'stretch' });
globalStyle(`${labelled} .tool-rail button[aria-label]`, { justifyContent: 'flex-start' });
globalStyle(
  '.shared-editor :is(button,summary):has(> .tool-label):is(:hover,:focus-visible)::after',
  {
    content: 'attr(aria-label)',
    position: 'absolute',
    top: 'calc(100% + 7px)',
    right: 0,
    padding: '5px 9px',
    borderRadius: 6,
    color: theme.paper,
    background: theme.ink,
    font: '500 13px/1.4 system-ui',
    whiteSpace: 'nowrap',
    zIndex: 6,
    pointerEvents: 'none',
  },
);
globalStyle(`${labelled} .shared-editor :has(> .tool-label)::after`, { display: 'none' });
globalStyle('.shared-editor .tool-rail :is(button,summary):has(.tool-label)::after', {
  right: 'auto',
  left: 'calc(100% + 8px)',
  top: 4,
  '@media': { '(max-width: 680px), (max-height: 550px)': { left: 0, top: '100%' } },
});
globalStyle('.shared-editor .board-navigation :is(button,summary):has(.tool-label)::after', {
  top: 'auto',
  bottom: 'calc(100% + 8px)',
});
globalStyle('.shared-editor :is(button,summary):focus-visible, .board-identity :focus-visible', {
  outline: `3px solid ${theme.accent}`,
  outlineOffset: 1,
  zIndex: 3,
});
globalStyle(
  '.shared-editor .shared-node:not(.is-selected):not(:hover):not(:focus-within) :is(.shared-node-port:not(.is-target),.zloz-ui-width-resize)',
  {
    '@media': { '(hover:hover) and (pointer:fine)': { opacity: 0 } },
  },
);

const rightDock = 'body:has([data-tool-side="right"]) .shared-editor .tool-rail';
const verticalDock = '(min-width: 681px) and (min-height: 551px)';
globalStyle(rightDock, {
  '@media': { [verticalDock]: { right: 12, left: 'auto', flexWrap: 'wrap-reverse' } },
});
globalStyle(
  `${rightDock} .board-popover-content, ${rightDock} :is(button,summary):has(.tool-label)::after`,
  { '@media': { [verticalDock]: { left: 'auto', right: 'calc(100% + 8px)' } } },
);

globalStyle('.board-page .board-title', { overflow: 'hidden' });
globalStyle('.board-page .board-identity nav :focus-visible', { outlineOffset: -3 });
globalStyle('.board-page .canvas-toolbar', {
  '@media': { '(max-width:680px)': { paddingInline: 4, columnGap: 4 } },
});
globalStyle('.board-page .board-session .canvas-mode select', {
  '@media': { '(max-width:390px)': { width: 98, paddingInline: 3 } },
});
globalStyle('.board-page .board-viewport-controls', {
  '@media': { '(max-width:370px)': { gap: 0 } },
});
globalStyle('.shared-editor .board-navigation :is(button,summary):has(.tool-label)::after', {
  '@media': { '(max-width:490px)': { fontSize: 12 } },
});
globalStyle(
  `${labelled} .board-controls button, ${labelled} .board-navigation :is(button,summary), ${labelled} .tool-rail button[aria-label], ${labelled} .tool-rail summary`,
  {
    '@media': {
      '(max-width:680px)': {
        fontSize: 12,
        whiteSpace: 'normal',
        gap: 3,
        padding: 5,
        flexDirection: 'column',
        textAlign: 'center',
        lineHeight: 1.15,
        maxWidth: 90,
      },
    },
  },
);
globalStyle(`${labelled} .shared-editor .tool-label`, {
  '@media': { '(max-width:680px)': { whiteSpace: 'normal', overflowWrap: 'anywhere' } },
});
globalStyle(`${labelled} .shared-editor .board-viewport-controls`, {
  '@media': { '(max-width:680px)': { display: 'contents' } },
});
globalStyle(`${labelled} .board-navigation`, {
  '@media': { '(max-width:680px)': { justifyContent: 'center' } },
});

const workshopPaper =
  '.shared-editor[data-canvas-emphasis="event-storming"] .shared-node[data-workshop-role]:not([data-workshop-role="lane"])';
for (const [role, color] of Object.entries({
  'domain-event': '#ffb46c',
  command: '#93ceff',
  policy: '#d4b8ff',
  actor: '#ffe78c',
  'external-system': '#f9bada',
  hotspot: '#ff918b',
})) {
  globalStyle(workshopPaper + '[data-workshop-role="' + role + '"]', {
    background: color,
    borderColor: 'rgba(25,18,12,.18)',
  });
}
globalStyle(
  workshopPaper + ' :is(.shared-node-title,.node-type,.node-name .team-icon,.workshop-hotspot)',
  { color: '#231d23' },
);
globalStyle(workshopPaper + ' .shared-node-title', {
  background: 'transparent',
  font: '600 15px/1.2 system-ui',
  textAlign: 'left',
});
globalStyle(workshopPaper + ' .node-name > span', {
  display: '-webkit-box',
  WebkitBoxOrient: 'vertical',
  WebkitLineClamp: 3,
  overflow: 'hidden',
});
globalStyle('.workshop-caption .node-type', {
  display: 'block',
  paddingLeft: 0,
  textTransform: 'none',
});
globalStyle('.workshop-caption .node-type::first-letter', { textTransform: 'uppercase' });
globalStyle(workshopPaper + '.is-selected', {
  outline: '3px solid ' + theme.accent,
  outlineOffset: 3,
});
globalStyle(workshopPaper + ' .shared-node-title:focus-visible', {
  outline: '2px solid currentColor',
});
globalStyle('.workshop-bar, .capture-panel', {
  position: 'absolute',
  zIndex: 3,
  background: theme.panel,
  color: theme.ink,
  border: '1px solid ' + theme.rule,
  borderRadius: 14,
  boxShadow: '0 5px 20px #0003',
  font: '500 14px/1.4 system-ui',
});
globalStyle('.workshop-bar', {
  top: 10,
  left: '50%',
  transform: 'translateX(-50%)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 4,
  padding: 4,
  width: 'max-content',
  maxWidth: '95%',
  flexWrap: 'wrap',
});
globalStyle('.mapping-preview summary', { cursor: 'pointer', padding: 10, borderRadius: 9 });
globalStyle('.mapping-preview p', {
  position: 'absolute',
  top: '100%',
  marginTop: 6,
  right: 0,
  width: 'min(310px,85vw)',
  background: theme.panel,
  padding: 14,
  border: '1px solid ' + theme.rule,
  borderRadius: 10,
});
globalStyle('.capture-panel', {
  bottom: 76,
  right: 14,
  padding: 16,
  width: 'min(324px,calc(100% - 28px))',
  display: 'grid',
  gap: 10,
  maxHeight: 'calc(100% - 94px)',
  overflow: 'auto',
});
globalStyle('.capture-row', {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 6,
  flexWrap: 'wrap',
});
globalStyle('.shared-editor :is(.capture-row,.workshop-bar) select', {
  borderRadius: 9,
  width: 'auto',
  minHeight: 40,
  font: '600 14px system-ui',
  color: theme.ink,
  backgroundColor: theme.raised,
});
globalStyle('.shared-editor .capture-row button', {
  borderRadius: 9,
  font: '600 14px system-ui',
  minHeight: 42,
});
globalStyle('.shared-editor .capture-row button:last-child:enabled', {
  background: theme.accent,
  color: theme.paper,
});
globalStyle('.capture-panel small', { fontSize: 13, color: theme.muted });
globalStyle('.capture-panel textarea', {
  width: '100%',
  minWidth: 0,
  padding: 10,
  resize: 'vertical',
  borderRadius: 8,
  background: theme.paper,
  color: theme.ink,
  border: '1px solid ' + theme.rule,
  font: '500 16px/1.4 system-ui',
});
globalStyle('.capture-panel textarea[aria-invalid=true] ~ #capture-status', {
  color: theme.danger,
});

globalStyle('.shared-editor .shared-node[data-workshop-role] .shared-node-title', {
  paddingBottom: 24,
});
globalStyle('.workshop-caption', {
  position: 'absolute',
  bottom: 14,
  left: 12,
  right: 12,
  pointerEvents: 'none',
  font: '600 13px/1.2 system-ui',
});

const domainCard = '.shared-editor[data-canvas-emphasis="ddd"] .shared-node[data-ddd-role]';
globalStyle(domainCard, {
  borderColor: theme.controlRule,
});
globalStyle(domainCard + '[data-ddd-role="bounded-context"]', {
  background: 'color-mix(in srgb, ' + theme.ddd + ' 10%, ' + theme.panel + ')',
  border: '2px solid ' + theme.ddd,
});
globalStyle(domainCard + '.is-selected', {
  outline: '3px solid ' + theme.accent,
  outlineOffset: 3,
});
globalStyle('.shared-editor .shared-node[data-ddd-role] .shared-node-title', {
  paddingBottom: 24,
  font: '600 15px/1.2 system-ui',
  textAlign: 'left',
});
globalStyle('.shared-editor .shared-node[data-ddd-role] .node-name > span', {
  display: '-webkit-box',
  WebkitBoxOrient: 'vertical',
  WebkitLineClamp: 3,
  overflow: 'hidden',
});
globalStyle('.shared-editor .shared-node[data-ddd-role] .workshop-caption', {
  bottom: 8,
  paddingTop: 5,
  borderTop: '1px solid ' + theme.rule,
});
globalStyle('.shared-editor .shared-node[data-ddd-role="bounded-context"] .workshop-caption', {
  left: 8,
  right: 8,
});
globalStyle('.shared-editor .shared-node[data-ddd-role="bounded-context"] .node-type', {
  fontSize: 11.5,
});
globalStyle(domainCard + ' .node-name .team-icon', { color: theme.ddd });
globalStyle('.shared-editor .shared-group.domain-aggregate[data-flow-group]', {
  border: '2px dashed ' + theme.ddd,
  borderRadius: 0,
  background: 'color-mix(in srgb, ' + theme.ddd + ' 5%, transparent)',
});
globalStyle('.shared-editor .domain-aggregate .shared-group-title', {
  borderRadius: 0,
  padding: '8px 14px',
  maxWidth: '44%',
  whiteSpace: 'nowrap',
  textOverflow: 'ellipsis',
  overflow: 'hidden',
  font: '600 16px system-ui',
});
globalStyle('.domain-aggregate .aggregate-type', {
  position: 'absolute',
  top: 12,
  right: 16,
  font: '600 12px system-ui',
  color: theme.ddd,
  textTransform: 'uppercase',
  letterSpacing: '.06em',
});
globalStyle('.shared-editor .ddd-panel', {
  gap: 14,
  padding: 18,
  width: 'min(338px,calc(100% - 28px))',
  gridTemplateColumns: 'minmax(0,1fr)',
});
globalStyle('.ddd-panel strong', { display: 'flex', alignItems: 'center', gap: 10, fontSize: 16 });
globalStyle('.ddd-panel strong svg', { color: theme.ddd });
globalStyle('.ddd-panel label', {
  display: 'grid',
  gap: 5,
  color: theme.muted,
  font: '600 13px system-ui',
});
globalStyle('.shared-editor .ddd-panel :is(input,select)', {
  borderRadius: 8,
  width: '100%',
  minWidth: 0,
  minHeight: 42,
  padding: '6px 10px',
  border: '1px solid ' + theme.controlRule,
  background: theme.paper,
  color: theme.ink,
  font: '500 16px system-ui',
});
globalStyle('.shared-editor .ddd-panel .capture-row button[aria-disabled=true]', {
  background: theme.raised,
  color: theme.muted,
  opacity: 1,
});
globalStyle('.shared-editor .domain-link', {
  font: '600 12px system-ui',
  padding: '4px 8px',
  minHeight: 32,
  maxWidth: 240,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
globalStyle('.shared-editor :is(.domain-link,.shared-connection)[aria-pressed="true"]', {
  borderColor: theme.accent,
  boxShadow: 'inset 0 0 0 1px ' + theme.accent,
});
globalStyle('.shared-editor :is(.domain-link,.shared-connection):focus-visible', {
  outline: '3px solid ' + theme.accent,
  outlineOffset: 2,
});
globalStyle('.shared-editor[data-canvas-emphasis="ddd"] .shared-connection', {
  font: '500 14px/1.4 system-ui',
  width: '100%',
  minHeight: 40,
  textAlign: 'left',
});

// Keep file actions in the browser's top layer, clear of the canvas and rails.
globalStyle('.board-command-list:not(.command-palette)', {
  width: 'min(16rem,calc(100vw - 12px))',
  maxHeight: 'min(70dvh,calc(100dvh - 100px))',
  top: 64,
  left: 'clamp(6px,18vw,calc(100vw - 16.5rem))',
  '@supports': {
    '(top: anchor(bottom))': {
      top: 'anchor(bottom)',
      left: 'clamp(6px,anchor(left),calc(100vw - 16.5rem))',
    },
  },
});
// Anchor to the stable File trigger. Firefox can flip the second popover
// above the viewport when its anchor is itself in the top layer.
// Programmatic showPopover does not establish an implicit anchor in all browsers.
for (const menu of ['file', 'edit', 'view', 'arrange', 'help']) {
  globalStyle(`#board-menu-${menu}-toggle`, { anchorName: `--${menu}-trigger` });
  globalStyle(`#board-menu-${menu}`, { positionAnchor: `--${menu}-trigger` });
}
globalStyle('.board-command-list.command-submenu', {
  top: 72,
  left: 'clamp(6px,calc(18vw + 16rem),calc(100vw - 16.5rem))',
  '@supports': {
    '(top: anchor(bottom))': {
      top: 'anchor(--file-trigger bottom, 64px)',
      left: 'clamp(6px,calc(anchor(--file-trigger left, 18vw) + 16.25rem),calc(100vw - 16.5rem))',
    },
  },
});
globalStyle('#edit-add.command-submenu', {
  '@supports': {
    '(top: anchor(bottom))': {
      top: 'anchor(--edit-trigger bottom, 64px)',
      left: 'clamp(6px,calc(anchor(--edit-trigger left, 18vw) + 16.25rem),calc(100vw - 16.5rem))',
    },
  },
});
globalStyle('.board-command-list > hr', {
  width: '100%',
  border: 0,
  borderTop: '1px solid ' + theme.rule,
  margin: '3px 0',
});
globalStyle('.board-command-list > button[aria-pressed=true]', {
  color: theme.accent,
  background: theme.raised,
});
globalStyle('.board-command-list > button[aria-pressed=true] > svg:last-child', {
  marginLeft: 'auto',
});
globalStyle('#rail-formats.command-submenu', {
  top: 'clamp(6px,calc(50dvh - 56px),calc(100dvh - 140px))',
  left: 76,
});
globalStyle('body:has([data-tool-side="right"]) #rail-formats.command-submenu', {
  left: 'auto',
  right: 76,
});
globalStyle('.board-command-list > button.command-back', {
  display: 'none',
  '@media': { '(max-width:680px)': { display: 'flex' } },
});
globalStyle(
  '.board-command-bar:has(:is(#file-formats,#file-exports):popover-open) #board-menu-file, .board-command-bar:has(#edit-add:popover-open) #board-menu-edit',
  {
    '@media': { '(max-width:680px)': { visibility: 'hidden' } },
  },
);
globalStyle(
  '.board-command-bar .command-submenu:popover-open,body:has([data-tool-side]) #rail-formats.command-submenu:popover-open',
  {
    '@media': {
      '(max-width:680px)': {
        top: 'min(100px,25dvh)',
        left: 'max(6px,calc(50% - 8rem))',
        right: 'auto',
      },
    },
  },
);
globalStyle(
  '.board-command-bar:has(#file-formats:popover-open) [popovertarget="file-formats"],.board-command-bar:has(#file-exports:popover-open) [popovertarget="file-exports"]',
  { background: theme.raised, color: theme.accent },
);
globalStyle('.board-command-list > :is(button,a)', {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  borderColor: 'transparent',
  textDecoration: 'none',
  color: theme.ink,
  letterSpacing: 0,
  fontWeight: 500,
});
globalStyle('.board-command-list > :is(button,a):is(:focus-visible,:hover)', {
  background: theme.raised,
  color: theme.accent,
});
globalStyle('.board-command-list > :is(button,a):focus-visible, .board-import :focus-visible', {
  outline: '2px solid ' + theme.accent,
  outlineOffset: -2,
});
globalStyle('.submenu-chevron, .command-submenu small', {
  marginInlineStart: 'auto',
  color: theme.muted,
});
globalStyle('.board-command-list .menu-hint', {
  fontSize: 12,
  color: theme.muted,
  margin: '0 10px 6px',
});
globalStyle('.team-icon.alchemy-hat', { color: 'light-dark(#7137bf,#c497ff)' });
globalStyle('.board-import, .board-import-content > section', { margin: 0, padding: 0 });
globalStyle('.board-import-content > section', { border: 0 });
globalStyle('.board-import', {
  height: 'auto',
  maxHeight: 'calc(100% - 12px)',
  width: 'min(420px,calc(100% - 16px))',
  borderRadius: 14,
  overflow: 'hidden',
});
globalStyle('.board-import:has(h3,select)', { width: 'min(660px,calc(100% - 16px))' });
globalStyle('.board-import > header h2', {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  fontSize: 17,
});
globalStyle('.board-import button', {
  font: '550 14px system-ui',
  borderRadius: 8,
  padding: '8px 12px',
  minHeight: 40,
  width: 'auto',
});
globalStyle('.board-import > header button', { borderColor: 'transparent', padding: 8 });
globalStyle('.board-import-sources', {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 8,
});
globalStyle('.board-import-sources label', { flex: '1 1 210px', minWidth: 0 });
globalStyle('.board-import-sources input[type=file]', {
  padding: 4,
  border: 0,
  background: 'transparent',
  width: '100%',
});
globalStyle('.board-import-sources input::file-selector-button', {
  padding: '10px 12px',
  background: theme.accent,
  color: theme.controlInk,
  border: 0,
  borderRadius: 8,
  cursor: 'pointer',
  marginRight: 8,
});
globalStyle('.board-import-content p:empty', { display: 'none' });
globalStyle('.board-import-content textarea', { minHeight: 112 });
globalStyle('#relationship-list.board-popover-content', {
  position: 'fixed',
  margin: 0,
  inset: 'auto 10px 76px auto',
  color: theme.ink,
  maxHeight: 'min(55dvh,440px)',
});
globalStyle('.shared-editor .relationship-browser:has(:popover-open) > button::after', {
  display: 'none',
});

globalStyle('.shortcut-row', {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 8,
  padding: '6px 10px',
  font: '13px/1.35 system-ui',
});
