// Pure module (no Deno/Node APIs) so it runs in the Edge Function and in Jest.
export type MembershipEmailKind = 'new_request' | 'approved' | 'rejected';
export type EmailLang = 'ca' | 'es';

const copy: Record<EmailLang, Record<MembershipEmailKind, (name: string, site: string) => { subject: string; text: string }>> = {
  ca: {
    new_request: (name, site) => ({
      subject: 'CAM 9B · Nova sol·licitud de soci',
      text: `${name} ha demanat fer-se soci del CAM 9B.\n\nRevisa-la a ${site}/admin/requests`,
    }),
    approved: (name, site) => ({
      subject: 'CAM 9B · Benvingut/da al club!',
      text: `Hola ${name},\n\nJa ets soci del CAM 9B. Entra a ${site} per veure el calendari, el material i tot el que és només per a socis.\n\nEns veiem a la muntanya!`,
    }),
    rejected: (name, site) => ({
      subject: 'CAM 9B · Sobre la teva sol·licitud',
      text: `Hola ${name},\n\nDe moment no hem pogut acceptar la teva sol·licitud de soci. Si vols, parla amb nosaltres a la Masia o torna-ho a sol·licitar des de ${site}.\n\nGràcies per l'interès!`,
    }),
  },
  es: {
    new_request: (name, site) => ({
      subject: 'CAM 9B · Nueva solicitud de socio',
      text: `${name} ha pedido hacerse socio del CAM 9B.\n\nRevísala en ${site}/admin/requests`,
    }),
    approved: (name, site) => ({
      subject: 'CAM 9B · ¡Bienvenido/a al club!',
      text: `Hola ${name},\n\nYa eres socio del CAM 9B. Entra en ${site} para ver el calendario, el material y todo lo que es solo para socios.\n\n¡Nos vemos en la montaña!`,
    }),
    rejected: (name, site) => ({
      subject: 'CAM 9B · Sobre tu solicitud',
      text: `Hola ${name},\n\nDe momento no hemos podido aceptar tu solicitud de socio. Si quieres, habla con nosotros en la Masia o vuelve a solicitarlo desde ${site}.\n\n¡Gracias por el interés!`,
    }),
  },
};

export function buildMembershipEmail(kind: MembershipEmailKind, lang: EmailLang, name: string, siteUrl: string) {
  const l: EmailLang = lang === 'es' ? 'es' : 'ca';
  return copy[l][kind](name, siteUrl.replace(/\/$/, ''));
}
