/**
 * invite-mail — sends one invitation email through Brevo.
 *
 * The app mints the one-time invitation link itself (the row stores only its
 * fingerprint), so this function never creates access: it takes an address and
 * the link that was just minted, and sends it from the verified company sender.
 * The key lives in a function secret and never reaches the browser.
 */
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const SENDER = { name: 'BSVI Technology', email: 'technologybsvi@gmail.com' }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)

  const key = Deno.env.get('BREVO_API_KEY')
  if (!key) return json({ error: 'no_key', detail: 'BREVO_API_KEY is not set on the project' }, 500)

  let body: any = {}
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad_body' }, 400)
  }
  const to = String(body?.email || '').trim()
  const link = String(body?.link || '').trim()
  const company = String(body?.company || 'PVM').trim()
  const inviter = String(body?.inviter || '').trim()
  const role = String(body?.role || '').trim()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return json({ error: 'bad_email' }, 400)
  if (!/^https?:\/\//.test(link)) return json({ error: 'bad_link' }, 400)

  const subject = `دعوة للانضمام إلى ${company} على PVM`
  const text = [
    `أهلاً،`,
    ``,
    `${inviter ? inviter + ' ' : ''}دعاك للانضمام إلى ${company} على PVM${role ? ` بدور ${role}` : ''}.`,
    `افتح الرابط لتعيين كلمة المرور والدخول:`,
    link,
    ``,
    `الرابط يعمل مرة واحدة ولهمدة محدودة، ولا يمكن استخدامه بعد انتهاء صلاحيته.`,
    `لو لم تكن تتوقع هذه الدعوة، تجاهل هذه الرسالة.`,
    ``,
    `— BSVI Technology`,
    `You have been invited to ${company} on PVM. Open the link to set your password: ${link}`,
  ].join('\n')

  const html = `<div dir="rtl" style="font-family:system-ui,Segoe UI,Arial,sans-serif;line-height:1.7;color:#15181d">
  <p>أهلاً،</p>
  <p>${inviter ? inviter + ' ' : ''}دعاك للانضمام إلى <strong>${company}</strong> على PVM${role ? ` بدور <strong>${role}</strong>` : ''}.</p>
  <p><a href="${link}" style="display:inline-block;background:#10243a;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">تعيين كلمة المرور والدخول</a></p>
  <p style="color:#555;font-size:13px">الرابط يعمل مرة واحدة ولهمدة محدودة. لو لم تكن تتوقع هذه الدعوة، تجاهل هذه الرسالة.</p>
  <hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0">
  <p style="color:#555;font-size:13px" dir="ltr">You have been invited to ${company} on PVM. <a href="${link}">Set your password and sign in</a>.</p>
  <p style="color:#777;font-size:12px">BSVI Technology</p>
</div>`

  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: SENDER,
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text,
        replyTo: { email: SENDER.email, name: SENDER.name },
      }),
    })
    const out = await res.json().catch(() => ({}))
    if (!res.ok) return json({ error: 'brevo_refused', status: res.status, detail: out }, 502)
    return json({ sent: true, messageId: out?.messageId || null, to })
  } catch (e) {
    return json({ error: 'send_failed', detail: String(e?.message || e) }, 500)
  }
})
