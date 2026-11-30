import { Img, Link } from '../components';
import { useBranding } from '../providers/branding';
import { getEmailAssetUrl } from '../utils/asset-url';
import { getSafeBrandingUrl } from '../utils/branding-url';

export type TemplateBrandingLogoProps = {
  assetBaseUrl: string;
  className?: string;
};

/**
 * Renders the email logo.
 *
 * - When custom branding is enabled with a logo, the branding logo is shown.
 *   If a safe (http/https) Brand Website is configured, the logo links to it.
 * - Otherwise the Documenso logo is shown.
 * - Brite (RLN-410): an envelope logo (`branding.envelopeLogo`) wins over both. It is never
 *   a link and is drawn 300x60 with HTML width/height attributes, because Outlook desktop
 *   ignores CSS image heights and the caller's `h-6` would shrink it to 24 px. CSS keeps
 *   its aspect ratio (`height: auto`, `max-width: 100%`) on narrow screens.
 */
export const BRITE_ENVELOPE_LOGO_WIDTH = 300;
export const BRITE_ENVELOPE_LOGO_HEIGHT = 60;

export const TemplateBrandingLogo = ({ assetBaseUrl, className = 'mb-4 h-6' }: TemplateBrandingLogoProps) => {
  const branding = useBranding();

  if (branding.envelopeLogo) {
    return (
      <Img
        src={branding.envelopeLogo}
        alt="Logo"
        width={BRITE_ENVELOPE_LOGO_WIDTH}
        height={BRITE_ENVELOPE_LOGO_HEIGHT}
        className="mb-4"
        style={{
          width: `${BRITE_ENVELOPE_LOGO_WIDTH}px`,
          // Outlook desktop sizes from the attributes; everyone else keeps the
          // aspect ratio when the column is narrower than 300 px.
          height: 'auto',
          maxWidth: '100%',
        }}
      />
    );
  }

  const hasCustomBrandingLogo = branding.brandingEnabled && Boolean(branding.brandingLogo);

  if (!hasCustomBrandingLogo) {
    const documensoLogoUrl = getEmailAssetUrl(assetBaseUrl, 'static/logo.png');

    return <Img src={documensoLogoUrl} alt="Brite Logo" className={className} />;
  }

  const brandingLogo = <Img src={branding.brandingLogo} alt="Branding Logo" className={className} />;

  const safeBrandingUrl = getSafeBrandingUrl(branding.brandingUrl);

  if (!safeBrandingUrl) {
    return brandingLogo;
  }

  return (
    <Link href={safeBrandingUrl} target="_blank">
      {brandingLogo}
    </Link>
  );
};

export default TemplateBrandingLogo;
