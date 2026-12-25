import type { Pack } from '@aquarium/aquarium-engine/packs';
import { escapeHtml, sendEmail } from './auth-emails.js';

/** Where the things of this pack are in the app. */
function whereToFind(pack: Pack) {
  const looks = [
    pack.themes.length > 0 && 'themes',
    pack.decorations.length > 0 && 'decorations',
  ].filter(Boolean);
  return [
    looks.length > 0 && `For its ${looks.join(' and ')}, open an aquarium and choose Decorate.`,
    pack.species.length > 0 && 'For its animals, make a new fish and choose Paint a 3D fish.',
  ].filter((line) => line !== false);
}

/**
 * Tells the buyer that a paid pack is in their account. The receipt, and the
 * notice about a refund, come from Stripe's service Link, whose name says
 * nothing to a parent. So this email names it, and is not a receipt itself.
 */
export async function sendPackEmail(buyer: { email: string; name: string | null }, pack: Pack) {
  const site = new URL(process.env.WEB_APP_URL ?? 'http://localhost:5173');
  const page = (path: string) => new URL(path, site).href;
  const hello = buyer.name ? `Hi ${buyer.name},` : 'Hi,';
  const ready = `Thank you! The ${pack.name} pack is in your account. You can use it in all your aquariums and on every TV.`;
  const places = whereToFind(pack);
  const receipt =
    'Your receipt comes in a separate email from Link, the Stripe service that takes our payments. Your card statement shows LINK.COM.';
  const giveBack =
    'Changed your mind? You can give the pack back within 14 days and get all of your money back. Open your profile and choose Give back.';

  const paragraph = (text: string) =>
    `<p style="font-size:15px;line-height:1.7;color:#476779;">${escapeHtml(text)}</p>`;
  const link = (path: string, text: string) =>
    `<a href="${escapeHtml(page(path))}" style="color:#07567b;">${text}</a>`;

  await sendEmail({
    to: buyer.email,
    subject: `Your ${pack.name} pack is ready`,
    text: [
      hello,
      '',
      ready,
      '',
      ...places,
      '',
      `Open my aquariums: ${page('/aquariums')}`,
      '',
      receipt,
      '',
      giveBack,
      `Your profile: ${page('/profile')}`,
      '',
      `Something wrong? Write to us: ${page('/feedback')}`,
      `Terms: ${page('/terms')}`,
      '',
      'Drawarium',
    ].join('\n'),
    html: `
      <!DOCTYPE html>
      <html lang="en">
        <head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Your pack is ready</title></head>
        <body style="margin:0;padding:40px 16px;background:#eaf5fa;font-family:Arial,Helvetica,sans-serif;color:#123c57;">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:520px;margin:0 auto;">
            <tr><td align="center" style="padding-bottom:24px;"><div style="font-size:26px;font-weight:700;color:#07567b;">Drawarium</div></td></tr>
            <tr><td style="background:#ffffff;border-radius:20px;padding:36px 32px;">
              <h1 style="font-size:24px;margin:0 0 18px;color:#123c57;">Your ${escapeHtml(pack.name)} pack is ready</h1>
              <p style="font-size:16px;line-height:1.6;">${escapeHtml(hello)}</p>
              ${paragraph(ready)}
              ${places.map(paragraph).join('')}
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0;"><tr><td style="background:#0786ba;border-radius:12px;"><a href="${escapeHtml(page('/aquariums'))}" style="display:inline-block;padding:15px 28px;color:#ffffff;text-decoration:none;font-size:16px;font-weight:700;">Open my aquariums</a></td></tr></table>
              ${paragraph(receipt)}
              ${paragraph(giveBack)}
              <p style="font-size:13px;line-height:1.6;color:#6c8998;">${link('/profile', 'Your profile')} · ${link('/feedback', 'Something wrong? Write to us')} · ${link('/terms', 'Terms')}</p>
            </td></tr>
          </table>
        </body>
      </html>
    `,
  });
}
