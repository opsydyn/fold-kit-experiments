import { globalStyle } from '@vanilla-extract/css';

globalStyle('.board-actions, .board-pages, .directory-header', {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  flexWrap: 'wrap',
});
globalStyle('.workspace-directory', {
  display: 'grid',
  gridTemplateColumns: 'minmax(0,1fr)',
  gap: 20,
});
globalStyle('.directory-header', { justifyContent: 'space-between', gap: 12 });
globalStyle('.board-search', {
  display: 'flex',
  flex: '1 1 18rem',
  maxWidth: '28rem',
  minWidth: 0,
  gap: 6,
});
globalStyle('.board-search input', { flex: '1', minWidth: 0 });
globalStyle('.admin .board-search :is(button,a)', { flex: '0 0 44px', padding: 0 });
globalStyle('.board-list', {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  background: 'var(--panel)',
  border: '1px solid var(--rule)',
  borderBottom: 0,
});
globalStyle('.board-list li, .board-list-heading', {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: 14,
  paddingInline: 12,
  borderBottom: '1px solid var(--rule)',
});
globalStyle('.board-list-heading', {
  background: 'var(--raised)',
  border: '1px solid var(--rule)',
  borderBottom: 0,
  paddingBlock: 8,
  fontSize: 12,
  color: 'var(--muted)',
});
globalStyle('.board-list li', { position: 'relative' });
globalStyle('.board-list li:focus-within, .board-list li:hover', { background: 'var(--raised)' });
globalStyle('.board-list a::after', { content: '""', position: 'absolute', inset: 0 });
globalStyle('.board-list a', {
  display: 'flex',
  alignItems: 'center',
  minHeight: 52,
  fontWeight: 550,
  paddingBlock: 6,
  gap: 12,
  color: 'var(--ink)',
  textDecoration: 'none',
  overflowWrap: 'anywhere',
});
globalStyle('.board-list svg', { color: 'var(--accent)' });
globalStyle('.board-list time, .board-pages', {
  fontSize: 13,
  color: 'var(--muted)',
  fontVariantNumeric: 'tabular-nums',
});
globalStyle('.board-empty', {
  padding: 24,
  background: 'var(--panel)',
  border: '1px solid var(--rule)',
});
globalStyle('.board-pages', { marginBlock: 16 });
globalStyle('#new-board', {
  width: 'min(24rem, calc(100% - 2rem))',
  padding: 24,
  background: 'var(--panel)',
  color: 'var(--ink)',
  border: '1px solid var(--team-control-rule)',
  boxShadow: '0 10px 34px rgb(0 0 0 / 22%)',
});
globalStyle('#new-board::backdrop', { background: 'rgb(0 0 0 / 25%)' });
globalStyle('.new-board-form, .new-board-form label', { display: 'grid', gap: 6 });
globalStyle('.new-board-form', { maxWidth: '32rem', gap: 16, marginTop: 16 });
globalStyle('.new-board-form :is(input, select)', {
  width: '100%',
  minHeight: 44,
  paddingInline: 10,
  background: 'var(--paper)',
  border: '1px solid var(--team-control-rule)',
});
globalStyle('.admin.import-board', { maxWidth: '44rem' });
globalStyle('.import-options', {
  marginTop: 20,
  background: 'var(--panel)',
  border: '1px solid var(--rule)',
});
globalStyle('.import-options details + details', { borderTop: '1px solid var(--rule)' });
globalStyle('.import-options summary', {
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0,1fr) auto',
  alignItems: 'center',
  gap: 14,
  padding: 16,
  color: 'var(--ink)',
  fontWeight: 650,
  listStyle: 'none',
});
globalStyle('.import-options summary::-webkit-details-marker', { display: 'none' });
globalStyle('.import-options summary:hover, .import-options details[open] summary', {
  background: 'var(--raised)',
});
globalStyle('.import-options summary small', { display: 'block' });
globalStyle('.import-options summary svg:first-child', {
  width: 24,
  height: 24,
  color: 'var(--accent)',
});
globalStyle('.import-options summary svg.alchemy-hat', { color: 'light-dark(#7137bf, #c497ff)' });
globalStyle('.import-options details[open] summary svg:last-child', { transform: 'rotate(90deg)' });
globalStyle('.import-options section, .create-diagram', {
  display: 'grid',
  gridTemplateColumns: 'minmax(0,1fr)',
  gap: 16,
  margin: 0,
  padding: 16,
});
globalStyle('.import-options :is(input,textarea,select,img)', { minWidth: 0, maxWidth: '100%' });
globalStyle('.import-options textarea', {
  minHeight: 110,
  resize: 'vertical',
  fontFamily: 'monospace',
});
globalStyle('.import-options button', { justifySelf: 'start' });
globalStyle('.import-options label:has(input[type=checkbox])', {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
});
globalStyle('.import-options input[type=checkbox]', { width: 20, accentColor: 'var(--accent)' });
globalStyle('.import-options button + button', { marginInlineStart: 6 });
globalStyle('.import-options :is(h3,p:empty)', { margin: 0 });
