// Deno-only (npm: import): excluded from the app's tsconfig.
import nodemailer from 'npm:nodemailer@6';

export async function send(to: string[], subject: string, text: string, tag = 'mailer', html?: string) {
  const host = Deno.env.get('SMTP_HOST');
  if (!host) {
    console.log(`[${tag}] SMTP not configured, would send`, { to, subject });
    return;
  }
  // Supabase Edge Functions block ports 25 and 587: use 465 (implicit TLS).
  const transport = nodemailer.createTransport({
    host,
    port: Number(Deno.env.get('SMTP_PORT') ?? 465),
    secure: true,
    auth: { user: Deno.env.get('SMTP_USER'), pass: Deno.env.get('SMTP_PASS') },
  });
  await transport.sendMail({ from: Deno.env.get('SMTP_FROM') ?? Deno.env.get('SMTP_USER'), to, subject, text, html });
}
