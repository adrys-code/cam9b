// Pure module (no Deno/Node APIs) so it runs in the Edge Function and in Jest.
// `.ts` extension: Deno needs it; tsconfig allows it (allowImportingTsExtensions).
import { actorFirstName } from './actorName.ts';
import { renderEmail, type EmailLink } from './emailLayout.ts';

export type MembershipEmailKind = 'new_request' | 'approved' | 'rejected';
export type EmailLang = 'ca' | 'es';

type Copy = { subject: string; text: string; title: string; paragraphs: string[]; button: EmailLink };

const copy: Record<EmailLang, Record<MembershipEmailKind, (name: string, site: string) => Copy>> = {
  ca: {
    new_request: (name, site) => ({
      subject: 'CAM 9B · Nova sol·licitud de soci',
      title: 'Nova sol·licitud de soci',
      paragraphs: [`${name} ha demanat fer-se soci del CAM 9B.`],
      button: { label: 'Revisar la sol·licitud', url: `${site}/admin/requests` },
      text: `${name} ha demanat fer-se soci del CAM 9B.\n\nRevisa-la a ${site}/admin/requests`,
    }),
    approved: (name, site) => ({
      subject: 'CAM 9B · Benvingut/da al club!',
      title: 'Benvingut/da al club!',
      paragraphs: [`Hola ${name},`, 'Ja ets soci del CAM 9B. Ja pots veure el calendari, el material i tot el que és només per a socis.', 'Ens veiem a la muntanya!'],
      button: { label: 'Entrar al CAM 9B', url: site },
      text: `Hola ${name},\n\nJa ets soci del CAM 9B. Entra a ${site} per veure el calendari, el material i tot el que és només per a socis.\n\nEns veiem a la muntanya!`,
    }),
    rejected: (name, site) => ({
      subject: 'CAM 9B · Sobre la teva sol·licitud',
      title: 'Sobre la teva sol·licitud',
      paragraphs: [`Hola ${name},`, "De moment no hem pogut acceptar la teva sol·licitud de soci. Si vols, parla amb nosaltres a la Masia o torna-ho a sol·licitar des del web.", "Gràcies per l'interès!"],
      button: { label: 'Anar al web', url: site },
      text: `Hola ${name},\n\nDe moment no hem pogut acceptar la teva sol·licitud de soci. Si vols, parla amb nosaltres a la Masia o torna-ho a sol·licitar des de ${site}.\n\nGràcies per l'interès!`,
    }),
  },
  es: {
    new_request: (name, site) => ({
      subject: 'CAM 9B · Nueva solicitud de socio',
      title: 'Nueva solicitud de socio',
      paragraphs: [`${name} ha pedido hacerse socio del CAM 9B.`],
      button: { label: 'Revisar la solicitud', url: `${site}/admin/requests` },
      text: `${name} ha pedido hacerse socio del CAM 9B.\n\nRevísala en ${site}/admin/requests`,
    }),
    approved: (name, site) => ({
      subject: 'CAM 9B · ¡Bienvenido/a al club!',
      title: '¡Bienvenido/a al club!',
      paragraphs: [`Hola ${name},`, 'Ya eres socio del CAM 9B. Ya puedes ver el calendario, el material y todo lo que es solo para socios.', '¡Nos vemos en la montaña!'],
      button: { label: 'Entrar en el CAM 9B', url: site },
      text: `Hola ${name},\n\nYa eres socio del CAM 9B. Entra en ${site} para ver el calendario, el material y todo lo que es solo para socios.\n\n¡Nos vemos en la montaña!`,
    }),
    rejected: (name, site) => ({
      subject: 'CAM 9B · Sobre tu solicitud',
      title: 'Sobre tu solicitud',
      paragraphs: [`Hola ${name},`, 'De momento no hemos podido aceptar tu solicitud de socio. Si quieres, habla con nosotros en la Masia o vuelve a solicitarlo desde la web.', '¡Gracias por el interés!'],
      button: { label: 'Ir a la web', url: site },
      text: `Hola ${name},\n\nDe momento no hemos podido aceptar tu solicitud de socio. Si quieres, habla con nosotros en la Masia o vuelve a solicitarlo desde ${site}.\n\n¡Gracias por el interés!`,
    }),
  },
};

/** The admins' subject naming who asked to join: «CAM 9B · Adrian vol fer-se soci/a». */
const REQUEST_SUBJECT: Record<EmailLang, (who: string) => string> = {
  ca: (who) => `CAM 9B · ${who} vol fer-se soci/a`,
  es: (who) => `CAM 9B · ${who} quiere hacerse socio/a`,
};

/** `email` (the requester's) names them in a new_request subject when `name` is empty. */
export function buildMembershipEmail(kind: MembershipEmailKind, lang: EmailLang, name: string, siteUrl: string, email?: string | null) {
  const l: EmailLang = lang === 'es' ? 'es' : 'ca';
  const c = copy[l][kind](name, siteUrl.replace(/\/$/, ''));
  const html = renderEmail({ lang: l, title: c.title, paragraphs: c.paragraphs, button: c.button });
  const who = kind === 'new_request' ? actorFirstName(name, email) : '';
  return { subject: who ? REQUEST_SUBJECT[l](who) : c.subject, text: c.text, html };
}
