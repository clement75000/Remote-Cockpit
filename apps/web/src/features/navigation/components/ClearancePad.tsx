import { Button, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Backspace24Regular } from '@fluentui/react-icons';
import { useState } from 'react';
import type { Airport } from '@remote-cockpit/maps';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import {
  canAddToken,
  clearanceText,
  nextTaxiwayChips,
  runwayDesignators,
  taxiwayNames,
  type ClearanceToken,
} from '../models/clearance-chips';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  line: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    minHeight: touchTarget.standard,
    paddingInline: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
  },
  text: {
    flexGrow: 1,
    minWidth: 0,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    overflowWrap: 'anywhere',
  },
  placeholder: { color: tokens.colorNeutralForeground3, fontWeight: tokens.fontWeightRegular },
  caption: { margin: 0, fontSize: tokens.fontSizeBase200, color: tokens.colorNeutralForeground3 },
  chips: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: tokens.spacingHorizontalS,
    maxHeight: '180px',
    overflowY: 'auto',
  },
  chip: {
    minWidth: touchTarget.standard,
    minHeight: touchTarget.standard,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
  },
  // ICAO signs: taxiway location sign yellow-on-black, runway mandatory sign white-on-red.
  taxiway: { color: aviationVars.avTaxiway },
  runway: { color: aviationVars.avWarning },
  modeOn: { outline: `2px solid ${aviationVars.avSelected}`, outlineOffset: '-2px' },
  actions: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalS },
  icon: { minWidth: touchTarget.standard, minHeight: touchTarget.standard },
});

export interface ClearancePadProps {
  readonly airport: Airport | null;
  readonly disabled: boolean;
  readonly pending: boolean;
  readonly onSet: (clearance: string) => void;
}

/**
 * Clearance by touch (docs/architecture/17 §8.4.2): the taxiways meeting the last one entered,
 * then HOLD SHORT or CROSS a runway. No virtual keyboard over the map.
 */
export function ClearancePad({ airport, disabled, pending, onSet }: ClearancePadProps) {
  const styles = useStyles();
  const [entries, setTokens] = useState<readonly ClearanceToken[]>([]);
  const [runwayMode, setRunwayMode] = useState<'holdShort' | 'cross' | null>(null);
  const [showAll, setShowAll] = useState(false);
  const text = clearanceText(entries);
  const open = canAddToken(entries);
  const add = (token: ClearanceToken) => {
    setTokens([...entries, token]);
    setRunwayMode(null);
    setShowAll(false);
  };
  const chips = runwayMode
    ? runwayDesignators(airport)
    : showAll
      ? taxiwayNames(airport)
      : nextTaxiwayChips(airport, entries);

  return (
    <div className={styles.root} role="group" aria-label="Clearance by touch">
      <div className={styles.line}>
        <output className={styles.text} aria-label="Clearance">
          {text || <span className={styles.placeholder}>Tap the taxiways as ATC reads them</span>}
        </output>
        <Button
          className={styles.icon}
          appearance="subtle"
          icon={<Backspace24Regular />}
          aria-label="Remove the last element"
          disabled={entries.length === 0}
          onClick={() => {
            setTokens(entries.slice(0, -1));
            setRunwayMode(null);
            setShowAll(false);
          }}
        />
      </div>
      {open ? (
        <>
          <p className={styles.caption}>
            {runwayMode
              ? `${runwayMode === 'holdShort' ? 'HOLD SHORT' : 'CROSS'}: which runway?`
              : entries.length === 0
                ? 'First taxiway'
                : showAll
                  ? 'All taxiways'
                  : 'Taxiways meeting the last one'}
          </p>
          <div className={styles.chips}>
            {chips.map((chip) => (
              <Button
                key={chip}
                className={mergeClasses(styles.chip, runwayMode ? styles.runway : styles.taxiway)}
                onClick={() => {
                  add(
                    runwayMode
                      ? { kind: runwayMode, runway: chip }
                      : { kind: 'taxiway', name: chip },
                  );
                }}
              >
                {chip}
              </Button>
            ))}
          </div>
          <div className={styles.actions}>
            <Button
              className={mergeClasses(styles.chip, runwayMode === 'holdShort' && styles.modeOn)}
              disabled={entries.length === 0}
              aria-pressed={runwayMode === 'holdShort'}
              onClick={() => {
                setRunwayMode(runwayMode === 'holdShort' ? null : 'holdShort');
              }}
            >
              HOLD SHORT ▾
            </Button>
            <Button
              className={mergeClasses(styles.chip, runwayMode === 'cross' && styles.modeOn)}
              disabled={entries.length === 0}
              aria-pressed={runwayMode === 'cross'}
              onClick={() => {
                setRunwayMode(runwayMode === 'cross' ? null : 'cross');
              }}
            >
              CROSS ▾
            </Button>
            <Button
              className={mergeClasses(styles.chip, showAll && !runwayMode && styles.modeOn)}
              disabled={entries.length === 0 || runwayMode !== null}
              aria-pressed={showAll}
              aria-label="Show all taxiways"
              onClick={() => {
                setShowAll(!showAll);
              }}
            >
              ALL TWY
            </Button>
          </div>
        </>
      ) : null}
      <Button
        className={styles.chip}
        appearance="primary"
        disabled={disabled || pending || entries.length === 0}
        onClick={() => {
          onSet(text);
        }}
      >
        {pending ? 'Resolving…' : 'SET ROUTE'}
      </Button>
    </div>
  );
}
