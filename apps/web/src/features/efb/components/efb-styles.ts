import { makeStyles, tokens } from '@fluentui/react-components';

/**
 * Shared layout of the EFB pages: a grid of cards. The shell's page region does the scrolling;
 * a scroller here too gave the page two nested vertical scrollbars.
 */
export const useEfbStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    paddingBottom: tokens.spacingVerticalM,
  },
  grid: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))',
    alignContent: 'start',
  },
  raw: {
    margin: 0,
    fontFamily: tokens.fontFamilyMonospace,
    // Reading size (13 px floor): raw METAR, TAF and OFP text is read in flight.
    fontSize: tokens.fontSizeBase300,
    color: tokens.colorNeutralForeground2,
    overflowWrap: 'anywhere',
    whiteSpace: 'pre-wrap',
  },
});
