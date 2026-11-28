import { style } from '@vanilla-extract/css';

export const chart = style({
  display: 'block',
  selectors: { '&:focus-visible': { outline: '2px solid #6366f1', outlineOffset: '4px' } },
});

/** One line is always reserved, so a value appearing never moves the page. */
export const readout = style({
  margin: '0.25rem 0 0',
  minHeight: '1.3em',
  fontSize: '0.8rem',
  lineHeight: 1.3,
  fontVariantNumeric: 'tabular-nums',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
