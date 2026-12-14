// Pure module (no Deno/Node APIs) so it runs in the Edge Function and in Jest.
export type EventEmailKind = 'signup' | 'accepted' | 'rejected' | 'left';
type EventEmailLang = 'ca' | 'es';

export type EventEmailParams = {
  eventTitle: string;
  eventUrl: string;
  personName: string;
  whatsappUrl?: string | null;
};

type Mail = { subject: string; text: string };

const copy: Record<EventEmailLang, Record<EventEmailKind, (p: EventEmailParams) => Mail>> = {
  ca: {
    signup: (p) => ({
      subject: `CAM 9B · Nova inscripció a «${p.eventTitle}»`,
      text: `${p.personName} s'ha apuntat a «${p.eventTitle}» i espera la teva resposta.\n\nAccepta-la o rebutja-la a ${p.eventUrl}`,
    }),
    accepted: (p) => ({
      subject: `CAM 9B · T'han acceptat a «${p.eventTitle}»`,
      text:
        `Hola ${p.personName},\n\nJa estàs dins de «${p.eventTitle}». Tots els detalls són a ${p.eventUrl}` +
        (p.whatsappUrl ? `\n\nUneix-te al grup de WhatsApp de la sortida: ${p.whatsappUrl}` : '') +
        `\n\nEns veiem a la muntanya!`,
    }),
    rejected: (p) => ({
      subject: `CAM 9B · Sobre la teva inscripció a «${p.eventTitle}»`,
      text: `Hola ${p.personName},\n\nAquesta vegada no t'hem pogut fer lloc a «${p.eventTitle}». Pots veure-la a ${p.eventUrl} i parlar amb l'organitzador si tens dubtes.\n\nFins a la propera!`,
    }),
    left: (p) => ({
      subject: `CAM 9B · Una baixa a «${p.eventTitle}»`,
      text: `${p.personName} s'ha donat de baixa de «${p.eventTitle}».\n\nConsulta qui hi va a ${p.eventUrl}`,
    }),
  },
  es: {
    signup: (p) => ({
      subject: `CAM 9B · Nueva inscripción en «${p.eventTitle}»`,
      text: `${p.personName} se ha apuntado a «${p.eventTitle}» y espera tu respuesta.\n\nAcéptala o recházala en ${p.eventUrl}`,
    }),
    accepted: (p) => ({
      subject: `CAM 9B · Te han aceptado en «${p.eventTitle}»`,
      text:
        `Hola ${p.personName},\n\nYa estás dentro de «${p.eventTitle}». Todos los detalles están en ${p.eventUrl}` +
        (p.whatsappUrl ? `\n\nÚnete al grupo de WhatsApp de la salida: ${p.whatsappUrl}` : '') +
        `\n\n¡Nos vemos en la montaña!`,
    }),
    rejected: (p) => ({
      subject: `CAM 9B · Sobre tu inscripción en «${p.eventTitle}»`,
      text: `Hola ${p.personName},\n\nEsta vez no hemos podido hacerte sitio en «${p.eventTitle}». Puedes verla en ${p.eventUrl} y hablar con el organizador si tienes dudas.\n\n¡Hasta la próxima!`,
    }),
    left: (p) => ({
      subject: `CAM 9B · Una baja en «${p.eventTitle}»`,
      text: `${p.personName} se ha dado de baja de «${p.eventTitle}».\n\nConsulta quién va en ${p.eventUrl}`,
    }),
  },
};

export function buildEventEmail(kind: EventEmailKind, lang: EventEmailLang, p: EventEmailParams): Mail {
  const l: EventEmailLang = lang === 'es' ? 'es' : 'ca';
  return copy[l][kind](p);
}
