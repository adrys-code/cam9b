// Pure module (no Deno/Node APIs) so it runs in the Edge Function and in Jest.
// Email-safe HTML: tables, inline styles, hosted PNG logo (Gmail blocks SVG and data: URIs).
// supabase/templates/*.html copy this markup by hand: keep them in sync when changing the design.

export const LOGO_URL = 'https://cam9b.pages.dev/email/logo.png';
export const SITE_URL = 'https://cam9b.pages.dev';
export const INSTAGRAM_URL = 'https://www.instagram.com/cam9barris/';

const FONT = "-apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
const C = {
  header: '#1f3a2e',
  body: '#eef2ee',
  card: '#ffffff',
  text: '#1b2a22',
  muted: '#5b6b62',
  button: '#e07a2e',
  buttonText: '#1b1b1b',
};

export type EmailLink = { label: string; url: string };

/** One row of an item list: an optional thumbnail, the name, a muted detail line and a right-hand note (price, quantity). */
export type EmailItem = { name: string; detail?: string; aside?: string; imageUrl?: string | null };
/** A list of items (e.g. the lines of an order), shown as rows between the paragraphs. */
export type EmailItemList = { items: EmailItem[]; total?: { label: string; value: string } };

export type RenderEmailParams = {
  lang: 'ca' | 'es';
  title: string;
  /** Plain text (escaped here), or an item list rendered as rows. */
  paragraphs: (string | EmailItemList)[];
  button?: EmailLink;
  /** Optional plain link under the button (e.g. the WhatsApp group). */
  secondaryLink?: EmailLink;
  footerNote?: string;
};

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderEmail({ lang, title, paragraphs, button, secondaryLink, footerNote }: RenderEmailParams): string {
  const p = (text: string) =>
    `<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:1.55;color:${C.text};">${escapeHtml(text).replace(/\n/g, '<br>')}</p>`;

  const THUMB = 64;
  const item = (it: EmailItem) => {
    const img = it.imageUrl
      ? `<td width="${THUMB + 12}" valign="top" style="width:${THUMB + 12}px;padding:8px 12px 8px 0;line-height:0;"><img src="${escapeHtml(it.imageUrl)}" width="${THUMB}" height="${THUMB}" alt="${escapeHtml(it.name)}" style="display:block;width:${THUMB}px;height:${THUMB}px;border:0;border-radius:8px;object-fit:cover;background:${C.body};"></td>`
      : '';
    const detail = it.detail
      ? `<br><span style="font-size:14px;color:${C.muted};">${escapeHtml(it.detail)}</span>`
      : '';
    return `<tr>${img}<td valign="middle"${it.imageUrl ? '' : ' colspan="2"'} style="padding:8px 0;font-family:${FONT};font-size:15px;line-height:1.4;color:${C.text};"><strong>${escapeHtml(it.name)}</strong>${detail}</td>
<td valign="middle" align="right" style="padding:8px 0 8px 12px;font-family:${FONT};font-size:15px;line-height:1.4;color:${C.text};white-space:nowrap;">${escapeHtml(it.aside ?? '')}</td></tr>`;
  };
  const list = (l: EmailItemList) => {
    const total = l.total
      ? `<tr><td colspan="2" style="padding:10px 0 0;border-top:1px solid ${C.body};font-family:${FONT};font-size:15px;font-weight:700;color:${C.text};">${escapeHtml(l.total.label)}</td>
<td align="right" style="padding:10px 0 0 12px;border-top:1px solid ${C.body};font-family:${FONT};font-size:15px;font-weight:700;color:${C.text};white-space:nowrap;">${escapeHtml(l.total.value)}</td></tr>`
      : '';
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;border-collapse:collapse;">
${l.items.map(item).join('\n')}
${total}
</table>`;
  };
  const block = (b: string | EmailItemList) => (typeof b === 'string' ? p(b) : list(b));

  const buttonHtml = button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 16px;"><tr>
<td align="center" bgcolor="${C.button}" style="border-radius:999px;background:${C.button};">
<a href="${escapeHtml(button.url)}" target="_blank" style="display:inline-block;padding:13px 28px;font-family:${FONT};font-size:16px;font-weight:700;line-height:1.2;color:${C.buttonText};text-decoration:none;border-radius:999px;">${escapeHtml(button.label)}</a>
</td></tr></table>`
    : '';

  const secondaryHtml = secondaryLink
    ? `<p style="margin:0 0 16px;font-family:${FONT};font-size:15px;line-height:1.5;color:${C.text};"><a href="${escapeHtml(secondaryLink.url)}" target="_blank" style="color:${C.header};font-weight:700;text-decoration:underline;">${escapeHtml(secondaryLink.label)}</a></p>`
    : '';

  const noteHtml = footerNote
    ? `<p style="margin:16px 0 0;font-family:${FONT};font-size:13px;line-height:1.5;color:${C.muted};">${escapeHtml(footerNote)}</p>`
    : '';

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:${C.body};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.body}" style="background:${C.body};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;">
<tr><td align="center" bgcolor="${C.header}" style="background:${C.header};border-radius:16px 16px 0 0;padding:28px 24px 22px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td align="center" bgcolor="#ffffff" style="background:#ffffff;border-radius:50%;padding:8px;line-height:0;">
<img src="${LOGO_URL}" width="72" height="72" alt="CAM 9B" style="display:block;width:72px;height:72px;border:0;border-radius:50%;">
</td></tr></table>
<p style="margin:12px 0 0;font-family:${FONT};font-size:13px;letter-spacing:2px;font-weight:700;color:#ffffff;">CAM 9B</p>
</td></tr>
<tr><td bgcolor="${C.card}" style="background:${C.card};border-radius:0 0 16px 16px;padding:28px 28px 20px;">
<h1 style="margin:0 0 16px;font-family:${FONT};font-size:22px;line-height:1.3;font-weight:700;color:${C.text};">${escapeHtml(title)}</h1>
${paragraphs.map(block).join('\n')}
${buttonHtml}
${secondaryHtml}
${noteHtml}
</td></tr>
<tr><td align="center" style="padding:20px 16px 8px;font-family:${FONT};font-size:12px;line-height:1.6;color:${C.muted};">
CAM 9B · Centre d'Activitats de Muntanya 9 Barris · Masia de la Guineueta, Nou Barris<br>
<a href="${SITE_URL}" target="_blank" style="color:${C.muted};text-decoration:underline;">cam9b.pages.dev</a> · <a href="${INSTAGRAM_URL}" target="_blank" style="color:${C.muted};text-decoration:underline;">Instagram</a>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
