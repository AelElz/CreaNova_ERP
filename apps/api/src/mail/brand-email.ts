import sharp from 'sharp';
import { escapeHtml } from '../security/html';

export type MailLang = 'en' | 'fr';
export type InlineImage = { filename: string; content: Buffer; cid: string; contentType: string };
export type BrandEmail = { subject: string; text: string; html: string };

const LOGO_CID = 'logo@creanova-hub';
const LOGO_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 199.69 194.87" width="160" height="156" fill="#ffffff"><path d="M69.89,6.41c19.51,0,35.78,6.81,49.7,20.82l7.81-9.94C113.37,5.81,96.91,0,78.47,0,33.73,0,0,34.42,0,80.06s34.18,81.87,77.8,81.87c6.15,0,12.16-.71,17.88-2.11v-7.62c-2.89.41-5.86.62-8.84.62-41.29,0-77.51-40.12-77.51-85.87C9.34,30.17,33.1,6.41,69.89,6.41ZM132.71,128.08c-5.16,10.32-15.5,18.42-28.47,22.26l.3,6.69c14.31-5.61,25.15-15.49,30.59-27.92l-2.42-1.03Z"/><path d="M196.77,37.32l2.46,54.78v83.8L100.7,35.07h-1.27v159.8h2.92l-1.5-36.08-.35-7.9-.6-13.42V53.66l98.52,140.84h1.27V37.32h-2.92Z"/></svg>';
let logo: Promise<InlineImage[]> | undefined;

/** White logo as a PNG inside the message: mail apps don't draw SVG and often block remote images. */
export function brandImages() {
  logo ??= sharp(Buffer.from(LOGO_SVG)).png().toBuffer().then((content) => [{ filename: 'logo.png', content, cid: LOGO_CID, contentType: 'image/png' }]);
  return logo;
}

const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Helvetica,Arial,sans-serif";
const SERIF = "Didot,'Bodoni 72',Georgia,'Times New Roman',serif";

/** CreaNova e-mail frame: teal header with the logo, white card, one button. Tables + inline styles, because mail apps need them. */
export function brandEmail(m: { lang: MailLang; subject: string; preview: string; title: string; paragraphs: string[]; button: { label: string; url: string }; note: string }): BrandEmail {
  const e = escapeHtml;
  const lines = m.lang === 'fr' ? ['Chaque montage. Chaque tournage.', 'Un seul endroit.'] : ['Every edit. Every shoot.', 'One place.'];
  const html = `<!doctype html>
<html lang="${m.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${e(m.subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f5f6;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${e(m.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f6;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td bgcolor="#157f87" style="background:#157f87;background-image:linear-gradient(165deg,#1f8f97 0%,#157f87 50%,#0e646a 100%);border-radius:12px 12px 0 0;padding:32px 36px 36px;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:14px;"><img src="cid:${LOGO_CID}" width="44" height="43" alt="CreaNova" style="display:block;border:0;"></td>
<td style="font-family:${SANS};font-size:17px;font-weight:600;color:#ffffff;">CreaNova <span style="font-weight:400;color:#d3eef0;">&amp; Roll Studio</span></td>
</tr></table>
<p style="margin:32px 0 0;font-family:${SANS};font-size:26px;line-height:1.2;font-weight:600;letter-spacing:-0.02em;color:#ffffff;">${e(lines[0])}<br><span style="font-family:${SERIF};font-weight:400;letter-spacing:0.02em;color:#fcdccd;">${e(lines[1])}</span></p>
</td></tr>
<tr><td style="background:#ffffff;border:1px solid #e4e6e8;border-top:0;border-radius:0 0 12px 12px;padding:36px;">
<h1 style="margin:0 0 16px;font-family:${SANS};font-size:24px;line-height:1.25;font-weight:600;letter-spacing:-0.02em;color:#17181a;">${e(m.title)}</h1>
${m.paragraphs.map((p) => `<p style="margin:0 0 14px;font-family:${SANS};font-size:16px;line-height:1.6;color:#3c3f44;">${e(p)}</p>`).join('\n')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 28px;"><tr><td bgcolor="#0f7279" style="border-radius:8px;background:#0f7279;"><a href="${e(m.button.url)}" style="display:inline-block;padding:13px 24px;font-family:${SANS};font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;">${e(m.button.label)}</a></td></tr></table>
<p style="margin:0;padding-top:20px;border-top:1px solid #e4e6e8;font-family:${SANS};font-size:13px;line-height:1.55;color:#6b6f76;">${e(m.note)}</p>
</td></tr>
<tr><td align="center" style="padding:22px 16px 0;font-family:${SANS};font-size:13px;color:#6b6f76;">© ${new Date().getFullYear()} CreaNova &amp; Roll Studio</td></tr>
</table></td></tr></table></body></html>`;
  const text = [m.title, ...m.paragraphs, `${m.button.label}: ${m.button.url}`, m.note, 'CreaNova & Roll Studio'].join('\n\n');
  return { subject: m.subject, text, html };
}

/**
 * Anyone can type anyone's address in the public form, so the message must not carry a stranger's
 * text: a "name" with links, digits or symbols is left out.
 */
const safeName = (s: string) => (/^[\p{L}\p{M}][\p{L}\p{M} '’-]{0,39}$/u.test(s.trim()) ? s.trim() : '');

export function signupReceivedEmail(firstName: string, lang: MailLang, origin: string): BrandEmail {
  const name = safeName(firstName);
  const button = (label: string) => ({ label, url: `${origin}/login` });
  if (lang === 'fr') {
    return brandEmail({
      lang, subject: 'Nous avons bien reçu votre demande · CreaNova Hub',
      preview: 'Un administrateur du studio va examiner votre demande.',
      title: name ? `Merci, ${name} !` : 'Merci !',
      paragraphs: [
        'Votre demande d’accès à CreaNova Hub est bien arrivée. Un administrateur du studio va l’examiner.',
        'Une fois votre demande acceptée, connectez-vous avec votre e-mail et le mot de passe que vous avez choisi.',
      ],
      button: button('Ouvrir CreaNova Hub'),
      note: 'Vous n’avez pas fait cette demande ? Ignorez cet e-mail. Aucun compte n’est ouvert sans l’accord d’un administrateur.',
    });
  }
  return brandEmail({
    lang, subject: 'We received your request · CreaNova Hub',
    preview: 'A studio admin will check your request.',
    title: name ? `Thank you, ${name}!` : 'Thank you!',
    paragraphs: [
      'Your request to join CreaNova Hub has arrived. A studio admin will check it.',
      'Once it is approved, sign in with your e-mail and the password you chose.',
    ],
    button: button('Open CreaNova Hub'),
    note: 'Didn’t ask for this? Ignore this e-mail. No account opens without an admin’s approval.',
  });
}
