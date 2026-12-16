// Pure module (no Deno/Node APIs) so it runs in the Edge Function and in Jest.
// `.ts` extension: Deno needs it; tsconfig allows it (allowImportingTsExtensions).
import { renderEmail, type EmailLink } from './emailLayout.ts';

/** going / not_going: an answer to a meeting or club event (rsvp), for its organizer. */
export type EventEmailKind = 'signup' | 'accepted' | 'rejected' | 'left' | 'going' | 'not_going';
type EventEmailLang = 'ca' | 'es';

export type EventEmailParams = {
  eventTitle: string;
  eventUrl: string;
  personName: string;
  whatsappUrl?: string | null;
};

type Mail = { subject: string; text: string; html: string };
type Copy = {
  subject: string;
  text: string;
  title: string;
  paragraphs: string[];
  button: EmailLink;
  secondaryLink?: EmailLink;
};

const whatsapp = (p: EventEmailParams, label: string): EmailLink | undefined =>
  p.whatsappUrl ? { label, url: p.whatsappUrl } : undefined;

const copy: Record<EventEmailLang, Record<EventEmailKind, (p: EventEmailParams) => Copy>> = {
  ca: {
    signup: (p) => ({
      subject: `CAM 9B · Nova inscripció a «${p.eventTitle}»`,
      text: `${p.personName} s'ha apuntat a «${p.eventTitle}» i espera la teva resposta.\n\nAccepta-la o rebutja-la a ${p.eventUrl}`,
      title: 'Nova inscripció',
      paragraphs: [`${p.personName} s'ha apuntat a «${p.eventTitle}» i espera la teva resposta.`],
      button: { label: 'Acceptar o rebutjar', url: p.eventUrl },
    }),
    accepted: (p) => ({
      subject: `CAM 9B · T'han acceptat a «${p.eventTitle}»`,
      text:
        `Hola ${p.personName},\n\nJa estàs dins de «${p.eventTitle}». Tots els detalls són a ${p.eventUrl}` +
        (p.whatsappUrl ? `\n\nUneix-te al grup de WhatsApp de la sortida: ${p.whatsappUrl}` : '') +
        `\n\nEns veiem a la muntanya!`,
      title: 'Ja hi ets!',
      paragraphs: [`Hola ${p.personName},`, `Ja estàs dins de «${p.eventTitle}». Tots els detalls són a la fitxa de la sortida.`, 'Ens veiem a la muntanya!'],
      button: { label: 'Veure la sortida', url: p.eventUrl },
      secondaryLink: whatsapp(p, 'Uneix-te al grup de WhatsApp de la sortida'),
    }),
    rejected: (p) => ({
      subject: `CAM 9B · Sobre la teva inscripció a «${p.eventTitle}»`,
      text: `Hola ${p.personName},\n\nAquesta vegada no t'hem pogut fer lloc a «${p.eventTitle}». Pots veure-la a ${p.eventUrl} i parlar amb l'organitzador si tens dubtes.\n\nFins a la propera!`,
      title: 'Sobre la teva inscripció',
      paragraphs: [
        `Hola ${p.personName},`,
        `Aquesta vegada no t'hem pogut fer lloc a «${p.eventTitle}». Si tens dubtes, parla amb l'organitzador.`,
        'Fins a la propera!',
      ],
      button: { label: 'Veure la sortida', url: p.eventUrl },
    }),
    left: (p) => ({
      subject: `CAM 9B · Una baixa a «${p.eventTitle}»`,
      text: `${p.personName} s'ha donat de baixa de «${p.eventTitle}».\n\nConsulta qui hi va a ${p.eventUrl}`,
      title: 'Una baixa',
      paragraphs: [`${p.personName} s'ha donat de baixa de «${p.eventTitle}».`],
      button: { label: 'Veure qui hi va', url: p.eventUrl },
    }),
    going: (p) => ({
      subject: `CAM 9B · ${p.personName} hi anirà a «${p.eventTitle}»`,
      text: `${p.personName} ha confirmat que vindrà a «${p.eventTitle}».\n\nConsulta qui hi va a ${p.eventUrl}`,
      title: 'Una confirmació',
      paragraphs: [`${p.personName} ha confirmat que vindrà a «${p.eventTitle}».`],
      button: { label: 'Veure qui hi va', url: p.eventUrl },
    }),
    not_going: (p) => ({
      subject: `CAM 9B · ${p.personName} ja no hi anirà a «${p.eventTitle}»`,
      text: `${p.personName} ha canviat la resposta: ja no vindrà a «${p.eventTitle}».\n\nConsulta qui hi va a ${p.eventUrl}`,
      title: 'Un canvi de resposta',
      paragraphs: [`${p.personName} ha canviat la resposta: ja no vindrà a «${p.eventTitle}».`],
      button: { label: 'Veure qui hi va', url: p.eventUrl },
    }),
  },
  es: {
    signup: (p) => ({
      subject: `CAM 9B · Nueva inscripción en «${p.eventTitle}»`,
      text: `${p.personName} se ha apuntado a «${p.eventTitle}» y espera tu respuesta.\n\nAcéptala o recházala en ${p.eventUrl}`,
      title: 'Nueva inscripción',
      paragraphs: [`${p.personName} se ha apuntado a «${p.eventTitle}» y espera tu respuesta.`],
      button: { label: 'Aceptar o rechazar', url: p.eventUrl },
    }),
    accepted: (p) => ({
      subject: `CAM 9B · Te han aceptado en «${p.eventTitle}»`,
      text:
        `Hola ${p.personName},\n\nYa estás dentro de «${p.eventTitle}». Todos los detalles están en ${p.eventUrl}` +
        (p.whatsappUrl ? `\n\nÚnete al grupo de WhatsApp de la salida: ${p.whatsappUrl}` : '') +
        `\n\n¡Nos vemos en la montaña!`,
      title: '¡Ya estás dentro!',
      paragraphs: [`Hola ${p.personName},`, `Ya estás dentro de «${p.eventTitle}». Todos los detalles están en la ficha de la salida.`, '¡Nos vemos en la montaña!'],
      button: { label: 'Ver la salida', url: p.eventUrl },
      secondaryLink: whatsapp(p, 'Únete al grupo de WhatsApp de la salida'),
    }),
    rejected: (p) => ({
      subject: `CAM 9B · Sobre tu inscripción en «${p.eventTitle}»`,
      text: `Hola ${p.personName},\n\nEsta vez no hemos podido hacerte sitio en «${p.eventTitle}». Puedes verla en ${p.eventUrl} y hablar con el organizador si tienes dudas.\n\n¡Hasta la próxima!`,
      title: 'Sobre tu inscripción',
      paragraphs: [
        `Hola ${p.personName},`,
        `Esta vez no hemos podido hacerte sitio en «${p.eventTitle}». Si tienes dudas, habla con el organizador.`,
        '¡Hasta la próxima!',
      ],
      button: { label: 'Ver la salida', url: p.eventUrl },
    }),
    left: (p) => ({
      subject: `CAM 9B · Una baja en «${p.eventTitle}»`,
      text: `${p.personName} se ha dado de baja de «${p.eventTitle}».\n\nConsulta quién va en ${p.eventUrl}`,
      title: 'Una baja',
      paragraphs: [`${p.personName} se ha dado de baja de «${p.eventTitle}».`],
      button: { label: 'Ver quién va', url: p.eventUrl },
    }),
    going: (p) => ({
      subject: `CAM 9B · ${p.personName} irá a «${p.eventTitle}»`,
      text: `${p.personName} ha confirmado que vendrá a «${p.eventTitle}».\n\nConsulta quién va en ${p.eventUrl}`,
      title: 'Una confirmación',
      paragraphs: [`${p.personName} ha confirmado que vendrá a «${p.eventTitle}».`],
      button: { label: 'Ver quién va', url: p.eventUrl },
    }),
    not_going: (p) => ({
      subject: `CAM 9B · ${p.personName} ya no irá a «${p.eventTitle}»`,
      text: `${p.personName} ha cambiado su respuesta: ya no vendrá a «${p.eventTitle}».\n\nConsulta quién va en ${p.eventUrl}`,
      title: 'Un cambio de respuesta',
      paragraphs: [`${p.personName} ha cambiado su respuesta: ya no vendrá a «${p.eventTitle}».`],
      button: { label: 'Ver quién va', url: p.eventUrl },
    }),
  },
};

export function buildEventEmail(kind: EventEmailKind, lang: EventEmailLang, p: EventEmailParams): Mail {
  const l: EventEmailLang = lang === 'es' ? 'es' : 'ca';
  const c = copy[l][kind](p);
  const html = renderEmail({
    lang: l,
    title: c.title,
    paragraphs: c.paragraphs,
    button: c.button,
    secondaryLink: c.secondaryLink,
  });
  return { subject: c.subject, text: c.text, html };
}
