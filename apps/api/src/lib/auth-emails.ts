import { reportServerError } from './error-alerts.js';
import { sendEmail as deliver } from './mailer.js';

/** Nobody sees on the page that an email failed, so it is reported here. */
export async function sendEmail(options: Parameters<typeof deliver>[0]) {
  try {
    await deliver(options);
  } catch (error) {
    reportServerError(error, `email: ${options.subject}`);
    throw error;
  }
}

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };

    return entities[char] ?? char;
  });
}

export async function sendPasswordResetEmail(email: string, name: string, resetUrl: string) {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(resetUrl);

  await sendEmail({
    to: email,
    subject: 'Reset your Drawarium password',
    text: [
      `Hi ${name},`,
      '',
      'We received a request to reset your password.',
      `Reset your password: ${resetUrl}`,
      '',
      'This link expires in 1 hour.',
      'If you did not request this, you can ignore this email.',
      '',
      'Drawarium',
    ].join('\n'),
    html: `
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>Reset your password</title>
        </head>
        <body style="margin:0;padding:40px 16px;background:#eaf5fa;font-family:Arial,Helvetica,sans-serif;color:#123c57;">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:520px;margin:0 auto;">
            <tr>
              <td align="center" style="padding-bottom:24px;">
                <div style="font-size:40px;">🐠</div>
                <div style="font-size:26px;font-weight:700;color:#07567b;">
                  Drawarium
                </div>
                <div style="font-size:13px;color:#5d8295;padding-top:6px;">
                  A little ocean full of imagination
                </div>
              </td>
            </tr>
            <tr>
              <td style="background:#ffffff;border-radius:20px;padding:36px 32px;">
                <h1 style="font-size:24px;margin:0 0 18px;color:#123c57;">
                  Reset your password
                </h1>
                <p style="font-size:16px;line-height:1.6;">
                  Hi ${safeName},
                </p>
                <p style="font-size:15px;line-height:1.7;color:#476779;">
                  We received a request to reset your Drawarium password.
                  Click the button below to create a new one.
                </p>
                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0;">
                  <tr>
                    <td style="background:#0786ba;border-radius:12px;">
                      <a href="${safeUrl}"
                         style="display:inline-block;padding:15px 28px;color:#ffffff;text-decoration:none;font-size:16px;font-weight:700;">
                        Reset My Password →
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="font-size:13px;color:#6c8998;line-height:1.6;">
                  This link expires in 1 hour.
                </p>
                <p style="font-size:13px;color:#6c8998;line-height:1.6;">
                  If you didn't request this, you can safely ignore this email.
                </p>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:24px;font-size:12px;color:#7194a5;">
                Made for little artists and big imaginations.
              </td>
            </tr>
          </table>
        </body>
      </html>
    `,
  });
}

export async function sendVerificationEmail(email: string, name: string, verificationUrl: string) {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(verificationUrl);

  await sendEmail({
    to: email,
    subject: 'Verify your Drawarium email',
    text: [
      `Hi ${name},`,
      '',
      'Drawarium email verification',
      'Please verify your email address.',
      '',
      `Verify your email: ${verificationUrl}`,
      '',
      'If you did not request this verification, you can ignore this email.',
      '',
      'Drawarium',
    ].join('\n'),
    html: `
      <!DOCTYPE html>
      <html lang="en">
        <head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /></head>
        <body style="margin:0;padding:40px 16px;background:#eaf5fa;font-family:Arial,Helvetica,sans-serif;color:#123c57;">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:520px;margin:0 auto;">
            <tr><td align="center" style="padding-bottom:24px;">
              <div style="font-size:40px;">🐠</div>
              <div style="font-size:26px;font-weight:700;color:#07567b;">Drawarium</div>
              <div style="font-size:13px;color:#5d8295;padding-top:6px;">A little ocean full of imagination</div>
            </td></tr>
            <tr><td style="background:#ffffff;border-radius:20px;padding:36px 32px;">
              <h1 style="font-size:24px;margin:0 0 18px;color:#123c57;">Verify your email 🐠</h1>
              <p style="font-size:16px;line-height:1.6;">Hi ${safeName},</p>
              <p style="font-size:15px;line-height:1.7;color:#476779;">Please verify this email address to complete your account setup or email change.</p>
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0;">
                <tr><td style="background:#0786ba;border-radius:12px;">
                  <a href="${safeUrl}" style="display:inline-block;padding:15px 28px;color:#ffffff;text-decoration:none;font-size:16px;font-weight:700;">Verify My Email →</a>
                </td></tr>
              </table>
              <p style="font-size:13px;color:#6c8998;line-height:1.6;">If you didn't request this verification, you can safely ignore this email.</p>
            </td></tr>
            <tr><td align="center" style="padding:24px;font-size:12px;color:#7194a5;">Made for little artists and big imaginations.</td></tr>
          </table>
        </body>
      </html>
    `,
  });
}

export async function sendEmailChangeConfirmation(
  currentEmail: string,
  name: string,
  newEmail: string,
  confirmationUrl: string,
) {
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(newEmail);
  const safeUrl = escapeHtml(confirmationUrl);
  await sendEmail({
    to: currentEmail,
    subject: 'Confirm your Drawarium email change',
    text: [
      `Hi ${name},`,
      '',
      `We received a request to change your Drawarium email to ${newEmail}.`,
      'Approve this change using the link below:',
      confirmationUrl,
      '',
      'After approval, check your new email address for a verification link.',
      'If you did not request this, do not approve the change.',
      '',
      'Drawarium',
    ].join('\n'),
    html: `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
      <body style="margin:0;padding:40px 16px;background:#eaf5fa;font-family:Arial,Helvetica,sans-serif;color:#123c57">
        <table role="presentation" width="100%" style="max-width:520px;margin:0 auto;border-spacing:0">
          <tr><td align="center" style="padding:0 0 24px"><div style="font-size:40px">🐠</div><div style="font-size:26px;font-weight:700;color:#07567b">Drawarium</div></td></tr>
          <tr><td style="background:#fff;border-radius:20px;padding:36px 32px"><h1 style="font-size:24px;margin:0 0 18px">Confirm your email change</h1>
            <p style="line-height:1.6">Hi ${safeName},</p><p style="line-height:1.7;color:#476779">Someone requested to change your account email to <strong>${safeEmail}</strong>.</p>
            <p style="line-height:1.7;color:#476779">Approve this request to continue. You'll then receive a verification link at the new address.</p>
            <p style="margin:28px 0"><a href="${safeUrl}" style="display:inline-block;background:#0786ba;color:#fff;border-radius:12px;padding:15px 28px;text-decoration:none;font-weight:700">Approve Email Change →</a></p>
            <p style="font-size:13px;color:#6c8998;line-height:1.6">Didn't request this? Ignore this email and keep your current address.</p>
          </td></tr><tr><td align="center" style="padding:24px;font-size:12px;color:#7194a5">Made for little artists and big imaginations.</td></tr>
        </table>
      </body></html>`,
  });
}

/** Somebody signs up again with an address that has an account. The page can't say so to strangers. */
export async function sendAccountExistsEmail(email: string, name: string, loginUrl: string) {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(loginUrl);

  await sendEmail({
    to: email,
    subject: 'You already have a Drawarium account',
    text: [
      `Hi ${name},`,
      '',
      'Somebody tried to sign up for Drawarium with this email. You already have an account, so there is no need for a new one.',
      '',
      `Sign in: ${loginUrl}`,
      '',
      'If you used Google before, choose "Continue with Google". If you forgot your password, you can set a new one on the same page.',
      '',
      "If this wasn't you, you can ignore this email.",
      '',
      'Drawarium',
    ].join('\n'),
    html: `
      <!DOCTYPE html>
      <html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>You already have an account</title></head>
      <body style="margin:0;padding:40px 16px;background:#eaf5fa;font-family:Arial,Helvetica,sans-serif;color:#123c57;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:520px;margin:0 auto;">
          <tr><td align="center" style="padding-bottom:24px;"><div style="font-size:26px;font-weight:700;color:#07567b;">Drawarium</div></td></tr>
          <tr><td style="background:#ffffff;border-radius:20px;padding:36px 32px;">
            <h1 style="font-size:24px;margin:0 0 18px;color:#123c57;">You already have an account</h1>
            <p style="font-size:16px;line-height:1.6;">Hi ${safeName},</p>
            <p style="font-size:15px;line-height:1.7;color:#476779;">Somebody tried to sign up for Drawarium with this email. You already have an account, so there is no need for a new one.</p>
            <table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0;"><tr><td style="background:#0786ba;border-radius:12px;"><a href="${safeUrl}" style="display:inline-block;padding:15px 28px;color:#ffffff;text-decoration:none;font-size:16px;font-weight:700;">Sign in</a></td></tr></table>
            <p style="font-size:15px;line-height:1.7;color:#476779;">If you used Google before, choose “Continue with Google”. If you forgot your password, you can set a new one on the same page.</p>
            <p style="font-size:13px;line-height:1.6;color:#6c8998;">If this wasn't you, you can ignore this email.</p>
          </td></tr>
        </table>
      </body></html>`,
  });
}

/** Sent only after a new account's first successful email verification. */
export async function sendWelcomeEmail(email: string, name: string) {
  const safeName = escapeHtml(name);
  const webUrl = (process.env.WEB_APP_URL ?? process.env.WEB_URL ?? 'http://localhost:5173')
    // For development this can be a list.
    .split(',')[0]!
    .trim()
    .replace(/\/$/, '');
  const aquariumUrl = `${webUrl}/aquariums`;
  // To be typed with a TV remote.
  const tvAddress = `${new URL(webUrl).host}/tv`;
  const safeAquariumUrl = escapeHtml(aquariumUrl);

  await sendEmail({
    to: email,
    subject: 'Welcome to Drawarium! 🐠',
    text: [
      `Hi ${name},`,
      '',
      'Your email is verified. Welcome to Drawarium!',
      '',
      'Here is how to get started:',
      '1. Draw a fish on screen, or take a photo of a paper drawing.',
      '2. Watch it swim in your aquarium.',
      `3. To see it on a TV, open ${tvAddress} in the TV's browser and scan the code with your phone.`,
      '',
      `Open My Aquarium: ${aquariumUrl}`,
      '',
      'Have fun creating your own little underwater world!',
      'Drawarium',
    ].join('\n'),
    html: `
      <!DOCTYPE html>
      <html lang="en">
        <head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Welcome to Drawarium</title></head>
        <body style="margin:0;padding:40px 16px;background:#eaf5fa;font-family:Arial,Helvetica,sans-serif;color:#123c57;">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:520px;margin:0 auto;">
            <tr><td align="center" style="padding-bottom:24px;">
              <div style="font-size:40px;">🐠</div>
              <div style="font-size:26px;font-weight:700;color:#07567b;">Drawarium</div>
              <div style="font-size:13px;color:#5d8295;padding-top:6px;">A little ocean full of imagination</div>
            </td></tr>
            <tr><td style="background:#ffffff;border-radius:20px;padding:36px 32px;">
              <h1 style="font-size:24px;margin:0 0 18px;color:#123c57;">Welcome to your ocean! 🐠</h1>
              <p style="font-size:16px;line-height:1.6;">Hi ${safeName},</p>
              <p style="font-size:15px;line-height:1.7;color:#476779;">Your email is verified and you're ready to bring your underwater world to life.</p>
              <p style="font-size:16px;font-weight:700;margin:24px 0 12px;">Get started in three easy steps</p>
              <ol style="font-size:15px;line-height:1.9;color:#476779;padding-left:22px;">
                <li>Draw a fish on screen, or take a photo of a paper drawing.</li>
                <li>Watch it swim in your aquarium.</li>
                <li>To see it on a TV, open <strong>${escapeHtml(tvAddress)}</strong> in the TV's browser and scan the code with your phone.</li>
              </ol>
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0;">
                <tr><td style="background:#0786ba;border-radius:12px;">
                  <a href="${safeAquariumUrl}" style="display:inline-block;padding:15px 28px;color:#ffffff;text-decoration:none;font-size:16px;font-weight:700;">Open My Aquarium →</a>
                </td></tr>
              </table>
              <p style="font-size:13px;line-height:1.6;color:#6c8998;">Made for little artists and big imaginations. Have fun creating together!</p>
            </td></tr>
            <tr><td align="center" style="padding:24px;font-size:12px;color:#7194a5;">Drawarium</td></tr>
          </table>
        </body>
      </html>
    `,
  });
}
