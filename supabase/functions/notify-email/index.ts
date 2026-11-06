// Emails each new notification (visit requests and answers, messages, matching homes,
// landlord answers) to the person it's for, if they've left email notifications on.
//
// Runs on a Database Webhook: Database → Webhooks → table public.notifications, event
// INSERT → this function, with an HTTP header x-webhook-secret set to WEBHOOK_SECRET.
// Secrets (Edge Functions → Secrets): RESEND_API_KEY, MAIL_FROM (e.g. "StayOs
// <hello@stayos.rent>", a domain verified in Resend), SITE_URL, WEBHOOK_SECRET.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const env = (k: string) => Deno.env.get(k) ?? '';
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

Deno.serve(async req => {
  if (req.method !== 'POST' || req.headers.get('x-webhook-secret') !== env('WEBHOOK_SECRET')) {
    return new Response('Forbidden', { status: 403 });
  }
  const { record: n } = await req.json();
  if (!n?.user_id || n.emailed_at) return new Response('skip');

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
  const [{ data: profile }, { data: account }] = await Promise.all([
    db.from('profiles').select('name, notify_email').eq('id', n.user_id).maybeSingle(),
    db.auth.admin.getUserById(n.user_id),
  ]);
  const to = account?.user?.email;
  if (!to || profile?.notify_email === false) return new Response('off');

  const site = env('SITE_URL') || 'https://stayos-rent.netlify.app';
  const link = /^(dashboard|home)\.html/.test(n.link ?? '') ? `${site}/${n.link}` : `${site}/dashboard.html`;
  const first = (profile?.name ?? '').split(' ')[0];
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#0d0d0d">
    <p style="font-size:22px;font-weight:800;margin:0 0 18px">Stay<span style="color:#5B22F5;font-family:Georgia,serif;font-style:italic;font-weight:400">Os</span></p>
    <p style="font-size:15px">${first ? `Hi ${esc(first)},` : 'Hi,'}</p>
    <p style="font-size:18px;font-weight:700;margin:0 0 6px">${esc(n.title)}</p>
    ${n.body ? `<p style="font-size:15px;line-height:1.5;margin:0 0 20px">${esc(n.body)}</p>` : ''}
    <a href="${esc(link)}" style="display:inline-block;padding:12px 20px;background:#D4FF1F;color:#0d0d0d;font-weight:700;text-decoration:none;border:2px solid #0d0d0d">Open StayOs</a>
    <p style="font-size:12px;color:#666;margin-top:28px">You get these because email notifications are on in Your account on StayOs. Turn them off there any time.</p>
  </div>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env('MAIL_FROM'), to, subject: n.title, html, text: `${n.title}\n\n${n.body ?? ''}\n\n${link}` }),
  });
  if (!res.ok) return new Response(`Resend: ${await res.text()}`, { status: 502 });
  await db.from('notifications').update({ emailed_at: new Date().toISOString() }).eq('id', n.id);
  return new Response('sent');
});
