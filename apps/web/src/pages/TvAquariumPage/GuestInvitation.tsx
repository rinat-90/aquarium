import { QRCodeSVG } from 'qrcode.react';

import { guestLink } from '../../lib/guest-api';
import { t } from '../../i18n';
import './GuestInvitation.css';

/** The code in the corner of the TV, while the owner lets guests in. */
export function GuestInvitation({ code }: { code: string }) {
  return (
    <aside className="guest-invitation">
      <QRCodeSVG value={guestLink(code)} size={200} title={t('Code for guests')} />
      <p>{t('Scan to add a fish')}</p>
    </aside>
  );
}
