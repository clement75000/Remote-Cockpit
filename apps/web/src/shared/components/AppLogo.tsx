import { makeStyles, mergeClasses } from '@fluentui/react-components';
import logoUrl from '../branding/logo.png';

const useStyles = makeStyles({
  logo: { display: 'block', flexShrink: 0, height: 'auto' },
});

export interface AppLogoProps {
  /** Displayed width and height, in CSS pixels (the image is 288 px: sharp up to 96 px at 3×). */
  readonly size: number;
  readonly className?: string;
  /** Empty when the app's name is already written next to the logo. */
  readonly alt?: string;
}

/** The Remote Cockpit app icon. */
export function AppLogo({ size, className, alt = 'Remote Cockpit' }: AppLogoProps) {
  const styles = useStyles();
  return (
    <img
      src={logoUrl}
      width={size}
      height={size}
      alt={alt}
      className={mergeClasses(styles.logo, className)}
    />
  );
}
