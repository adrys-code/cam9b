// Pure module (no Deno/Node APIs) so it runs in the Edge Functions and in Jest.
// The welcome email of a person the admins signed up in bulk (admin-import-users): a link to
// choose a password. renderEmail escapes its input: pass raw strings.
import { renderEmail } from './emailLayout.ts';
import type { ImportRole } from './userImport.ts';

type Lang = 'ca' | 'es';
type Mail = { subject: string; text: string; html: string };

/** The site's callback verifies the invite token, then sends the person to choose a password. */
export function inviteLink(siteUrl: string, hashedToken: string): string {
  return `${siteUrl.replace(/\/$/, '')}/auth/callback?token_hash=${encodeURIComponent(hashedToken)}&type=invite`;
}

const ROLE: Record<Lang, Record<ImportRole, string | null>> = {
  ca: { user: null, member: 'com a soci/a', admin: 'com a administrador/a' },
  es: { user: null, member: 'como socio/a', admin: 'como administrador/a' },
};

export function buildInviteEmail(lang: Lang, p: { name: string; role: ImportRole; link: string }): Mail {
  const l: Lang = lang === 'es' ? 'es' : 'ca';
  const as = ROLE[l][p.role];
  const c =
    l === 'es'
      ? {
          subject: 'Bienvenido/a al CAM 9B',
          title: 'Bienvenido/a al CAM 9B',
          hello: `Hola ${p.name},`,
          body: `El club te ha dado de alta en la app del CAM 9B${as ? ` ${as}` : ''}. Para entrar, crea tu contraseña con este enlace (también puedes entrar con Google si usas este mismo email).`,
          later: 'Si el enlace ha caducado, ve a «Entrar» → «He olvidado la contraseña».',
          button: 'Crea la contraseña',
        }
      : {
          subject: 'Benvingut/da al CAM 9B',
          title: 'Benvingut/da al CAM 9B',
          hello: `Hola ${p.name},`,
          body: `El club t'ha donat d'alta a l'app del CAM 9B${as ? ` ${as}` : ''}. Per entrar, crea la teva contrasenya amb aquest enllaç (també pots entrar amb Google si fas servir aquest mateix email).`,
          later: "Si l'enllaç ha caducat, ves a «Entrar» → «He oblidat la contrasenya».",
          button: 'Crea la contrasenya',
        };
  const html = renderEmail({ lang: l, title: c.title, paragraphs: [c.hello, c.body, c.later], button: { label: c.button, url: p.link } });
  return { subject: c.subject, text: `${c.hello}\n\n${c.body}\n\n${p.link}\n\n${c.later}`, html };
}
