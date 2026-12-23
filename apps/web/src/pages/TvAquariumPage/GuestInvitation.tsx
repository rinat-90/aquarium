import { QRCodeSVG } from 'qrcode.react';

import { guestLink } from '../../lib/guest-api';
import './GuestInvitation.css';

/** The code in the corner of the TV, while the owner lets guests in. */
export function GuestInvitation({ code }: { code: string }) {
  return (
    <aside className="guest-invitation">
      <QRCodeSVG value={guestLink(code)} size={200} title="Code for guests" />
      <p>Scan to add a fish</p>
    </aside>
  );
}
