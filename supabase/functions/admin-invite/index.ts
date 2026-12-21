//  - resend   : issue a fresh link, inside the mail service's hourly limit.
//  - revoke   : end the account's access at the source (ban + suspend the member).
//  - mark     : the invitee's own browser reports that the link was opened and
//               that the password was set, so the inviter sees real state.
// The caller's identity and authority are always checked here, never in the browser.
import { createClient } from 'npm:@supabase/supabase-js@2';
const URL_ = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const svc = createClient(URL_, SERVICE);
// Mail now leaves through the company's own sender (Brevo), configured as the
// project's custom SMTP: 300 messages a day on the free plan, and Supabase
// throttles the project at 100 an hour. The hourly cap is enforced here so the
// screen can state the real ceiling instead of the old shared-mailer two.
const MAIL_PER_HOUR = 100;
const MAIL_PER_DAY = 300;
const RESEND_COOLDOWN_MIN = 10;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const reply = (body, status = 200)=>new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors,
      'Content-Type': 'application/json'
    }
  });
const wrap = (id, inner)=>({
    id,
    data: inner
  });
const invIdFor = (tenantId, token)=>`membership_invitations:${tenantId}:${token}`;
async function readInvite(tenantId, token) {
  const { data } = await svc.from('records').select('data').eq('id', invIdFor(tenantId, token)).maybeSingle();
  return data?.data?.data || null;
}
async function writeInvite(tenantId, token, payload) {
  return svc.from('records').upsert({
    id: invIdFor(tenantId, token),
    collection: 'membership_invitations',
    doc_id: token,
    tenant_id: tenantId,
    data: wrap(token, payload),
    updated_at: new Date().toISOString()
  }, {
    onConflict: 'id'
  });
}
async function audit(tenantId, key, actor, action, detail, resourceId) {
  await svc.from('records').upsert({
    id: `audit_events:${tenantId}:${key}`,
    collection: 'audit_events',
    doc_id: key,
    tenant_id: tenantId,
    data: wrap(key, {
      id: key,
      at: new Date().toISOString(),
      actor: actor?.id || null,
      actorEmail: actor?.email || null,
      action,
      resourceType: 'membership_invitation',
      resourceId,
      detail
    }),
    updated_at: new Date().toISOString()
  }, {
    onConflict: 'id'
  });
}
// ── the message that lands ────────────────────────────────────────────────
// The account and its one-time link are made with generateLink, which sends
// nothing. The invitee's inbox gets our own message: Arabic, RTL, signed
// BSVI Technology, with the inviter, the role and the expiry stated. The
// mailer's default English template is never used.
const COMPANY = 'BSVI Technology';
const SENDER = { name: COMPANY, email: 'technologybsvi@gmail.com' };
function inviteMail({ link, inviter, roleLabel, company, days }) {
  const subject = `دعوة للانضمام إلى ${company} على PVM`;
  const expiry = `الرابط صالح ${days} ${days === 1 ? 'يوم' : 'أيام'} ويعمل مرة واحدة.`;
  const who = inviter ? `${inviter} دعاك` : 'أنت مدعو';
  const role = roleLabel ? ` بدور <strong>${roleLabel}</strong>` : '';
  const html = `<div dir="rtl" style="font-family:system-ui,Segoe UI,Arial,sans-serif;line-height:1.8;color:#15181d;max-width:520px">
  <p>أهلاً،</p>
  <p>${who} للانضمام إلى <strong>${company}</strong> على PVM${role}.</p>
  <p><a href="${link}" style="display:inline-block;background:#10243a;color:#fff;padding:11px 18px;border-radius:8px;text-decoration:none">تعيين كلمة المرور والدخول</a></p>
  <p style="color:#555;font-size:13px">${expiry} لو لم تكن تتوقع هذه الدعوة، تجاهل هذه الرسالة.</p>
  <hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0">
  <p style="color:#555;font-size:13px" dir="ltr">You have been invited to ${company} on PVM. <a href="${link}">Set your password and sign in</a>. This link works once and expires.</p>
  <p style="color:#777;font-size:12px">${COMPANY}</p>
</div>`;
  const text = [
    'أهلاً،',
    '',
    `${who} للانضمام إلى ${company} على PVM${roleLabel ? ' بدور ' + roleLabel : ''}.`,
    'افتح الرابط لتعيين كلمة المرور والدخول:',
    link,
    '',
    expiry,
    'لو لم تكن تتوقع هذه الدعوة، تجاهل هذه الرسالة.',
    '',
    '— BSVI Technology',
    `You have been invited to ${company} on PVM. Open the link to set your password: ${link}`
  ].join('\n');
  return { subject, html, text };
}
async function sendInviteMail({ to, link, inviter, roleLabel, company = 'PVM', days }) {
  const key = Deno.env.get('BREVO_API_KEY');
  if (!key) return { ok: false, reason: 'MAIL_KEY_MISSING' };
  const { subject, html, text } = inviteMail({ link, inviter, roleLabel, company, days });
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
        replyTo: SENDER
      })
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, reason: out?.message || `BREVO_${res.status}` };
    return { ok: true, messageId: out?.messageId || null };
  } catch (err) {
    return { ok: false, reason: String(err?.message || err) };
  }
}

/** How many real e-mails this tenant has asked for in the last hour. */ async function mailSentLastHour(tenantId) {
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { data } = await svc.from('records').select('data').eq('tenant_id', tenantId).eq('collection', 'membership_invitations');
  const rows = (data || []).map((r)=>r?.data?.data).filter(Boolean);
  return rows.filter((r)=>r.channel === 'email' && r.lastEmailAt && r.lastEmailAt >= since).length;
}
Deno.serve(async (req)=>{
  if (req.method === 'OPTIONS') return new Response('ok', {
    headers: cors
  });
  if (req.method !== 'POST') return reply({
    error: 'METHOD'
  }, 405);
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return reply({
    error: 'NO_SESSION'
  }, 401);
  const { data: who, error: whoErr } = await svc.auth.getUser(jwt);
  if (whoErr || !who?.user) return reply({
    error: 'NO_SESSION'
  }, 401);
  let body = {};
  try {
    body = await req.json();
  } catch  {
    return reply({
      error: 'BAD_REQUEST'
    }, 400);
  }
  const { data: caller } = await svc.from('members').select('id, email, tenant_id, role, is_owner, can_write, status, scope_type, scope_id').eq('id', who.user.id).maybeSingle();
  // ── the invitee's own reports (no admin rights needed) ──────────────────
  if (String(body?.action || '') === 'mark') {
    const kind = String(body?.kind || '');
    if (![
      'opened',
      'accepted'
    ].includes(kind)) return reply({
      error: 'BAD_KIND'
    }, 400);
    const tenantId = caller?.tenant_id || String(body?.tenantId || '');
    if (!tenantId) return reply({
      error: 'NO_TENANT'
    }, 404);
    let token = String(body?.token || '').trim();
    let inv = token ? await readInvite(tenantId, token) : null;
    if (!inv) {
      // No token in the address bar: find the invitation that belongs to this
      // person's own account in this tenant.
      const { data: rows } = await svc.from('records').select('data').eq('tenant_id', tenantId).eq('collection', 'membership_invitations');
      for (const row of rows || []){
        const d = row?.data?.data;
        if (d && d.authUserId === who.user.id) {
          inv = d;
          token = String(d.token || d.id || '');
          break;
        }
      }
    }
    if (!inv || !token) return reply({
      error: 'INVITE_NOT_FOUND'
    }, 404);
    const mine = inv.authUserId === who.user.id || String(inv.email || '').toLowerCase() === String(who.user.email || '').toLowerCase();
    if (!mine) return reply({
      error: 'NOT_YOUR_INVITE'
    }, 403);
    if (inv.state === 'revoked') return reply({
      error: 'REVOKED'
    }, 409);
    if (inv.state === 'accepted') return reply({
      error: 'ALREADY_ACCEPTED',
      state: 'accepted'
    }, 409);
    // The date on the invitation is a gate, not a note. An invitation past its
    // expiry grants nothing, and it leaves nothing behind: the account and the
    // member row are removed here, so a late link cannot be half-accepted.
    const expiresAtMs = inv.expiresAt ? new Date(inv.expiresAt).getTime() : 0;
    if (!expiresAtMs || Date.now() > expiresAtMs) {
      const uid = inv.authUserId || who.user.id;
      try {
        await svc.from('members').delete().eq('id', uid);
        await svc.auth.admin.deleteUser(uid);
      } catch  {}
      await writeInvite(tenantId, token, {
        ...inv,
        state: 'expired',
        status: 'expired',
        expiredAt: new Date().toISOString()
      });
      await audit(tenantId, `expired:${token}`, null, 'membership.invite_expired', `${inv.email} · link opened after expiry`, invIdFor(tenantId, token));
      return reply({
        error: 'INVITE_EXPIRED',
        expiresAt: inv.expiresAt || null
      }, 410);
    }
    const at = new Date().toISOString();
    const next = kind === 'accepted' ? {
      ...inv,
      state: 'accepted',
      status: 'accepted',
      acceptedAt: inv.acceptedAt || at,
      openedAt: inv.openedAt || at
    } : inv.state === 'accepted' ? inv : {
      ...inv,
      state: 'opened',
      status: 'opened',
      openedAt: inv.openedAt || at
    };
    await writeInvite(tenantId, token, next);
    if (kind === 'accepted') await audit(tenantId, `accept:${token}`, null, 'membership.invite_accepted', `${inv.email} · password set by the invitee`, invIdFor(tenantId, token));
    return reply({
      ok: true,
      state: next.state
    });
  }
  // Everything below is an administrator action.
  if (!caller || caller.status !== 'active') return reply({
    error: 'NOT_ACTIVE'
  }, 403);
  // Roles live in the member's role list, not in the single legacy `role`
  // column (which only ever says "member"). Reading the role list is what lets
  // a tenant administrator invite; without it only the owner could.
  const adminRoles = [
    'tenant-admin',
    'owner',
    'admin'
  ];
  let callerRoles = caller.role ? [
    String(caller.role)
  ] : [];
  if (!callerRoles.some((r)=>adminRoles.includes(r))) {
    const { data: guRows } = await svc.from('records').select('data').eq('tenant_id', caller.tenant_id).eq('collection', 'governance_users');
    const mine = (guRows || []).map((r)=>r?.data?.data).find((d)=>String(d?.email || '').toLowerCase() === String(caller.email || '').toLowerCase());
    if (Array.isArray(mine?.roleIds)) callerRoles = callerRoles.concat(mine.roleIds.map(String));
  }
  const mayInvite = caller.is_owner || callerRoles.some((r)=>adminRoles.includes(r));
  if (!mayInvite || !caller.can_write) return reply({
    error: 'NOT_ALLOWED_TO_INVITE'
  }, 403);
  const tenantId = caller.tenant_id;
  // ── revoke: end access at the source, not just in this browser ──────────
  if (String(body?.action || '') === 'revoke') {
    const token = String(body?.token || '').trim();
    const invData = await readInvite(tenantId, token);
    const authUserId = invData?.authUserId || String(body?.authUserId || '') || null;
    if (!authUserId) return reply({
      error: 'INVITE_NOT_FOUND'
    }, 404);
    const { data: member } = await svc.from('members').select('id,tenant_id').eq('id', authUserId).maybeSingle();
    if (member && member.tenant_id !== tenantId) return reply({
      error: 'WRONG_TENANT'
    }, 403);
    // Ban through the auth admin REST endpoint directly: this is the call that
    // actually stops the account signing in again.
    const banRes = await fetch(`${URL_}/auth/v1/admin/users/${authUserId}`, {
      method: 'PUT',
      headers: {
        apikey: SERVICE,
        Authorization: `Bearer ${SERVICE}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        ban_duration: '876000h'
      })
    });
    if (!banRes.ok) return reply({
      error: 'BAN_FAILED',
      detail: (await banRes.text()).slice(0, 200)
    }, 500);
    await svc.from('members').update({
      status: 'suspended'
    }).eq('id', authUserId);
    if (invData) {
      await writeInvite(tenantId, token, {
        ...invData,
        state: 'revoked',
        status: 'revoked',
        revokedAt: new Date().toISOString(),
        revokedBy: caller.email
      });
    }
    await audit(tenantId, `revoke:${token}`, caller, 'membership.revoke', `${invData?.email || authUserId} · access ended`, invIdFor(tenantId, token));
    return reply({
      revoked: true,
      authUserId
    });
  }
  // ── resend: a fresh link, inside the hourly mail cap ───────────────────
  if (String(body?.action || '') === 'resend') {
    const token = String(body?.token || '').trim();
    const inv = await readInvite(tenantId, token);
    if (!inv) return reply({
      error: 'INVITE_NOT_FOUND'
    }, 404);
    if (inv.state === 'revoked') return reply({
      error: 'REVOKED'
    }, 409);
    const last = inv.lastSentAt ? new Date(inv.lastSentAt).getTime() : 0;
    if (Date.now() - last < RESEND_COOLDOWN_MIN * 60_000) {
      return reply({
        error: 'RESEND_COOLDOWN',
        minutes: RESEND_COOLDOWN_MIN
      }, 429);
    }
    const channel = String(body?.channel || inv.channel || 'email');
    const base = String(body?.redirectTo || `${new URL(req.url).origin}`).replace(/\/functions\/v1.*$/, '').replace(/#.*$/, '');
    const redirectTo = `${base}#/set-password`;
    if (channel === 'email') {
      const used = await mailSentLastHour(tenantId);
      if (used >= MAIL_PER_HOUR) return reply({
        error: 'MAIL_LIMIT',
        limit: MAIL_PER_HOUR
      }, 429);
    }
    const link = await svc.auth.admin.generateLink({
      type: inv.hasPassword ? 'recovery' : 'invite',
      email: inv.email,
      options: {
        redirectTo
      }
    });
    const actionLink = link.data?.properties?.action_link || '';
    if (link.error || !actionLink) return reply({
      error: 'LINK_FAILED',
      detail: link.error?.message || ''
    }, 500);
    const sentAt = new Date().toISOString();
    await writeInvite(tenantId, token, {
      ...inv,
      channel,
      state: inv.state === 'accepted' ? 'accepted' : 'sent',
      lastSentAt: sentAt,
      lastEmailAt: channel === 'email' ? sentAt : inv.lastEmailAt || null,
      sends: (inv.sends || 1) + 1,
      expiresAt: new Date(Date.now() + 7 * 86400000).toISOString()
    });
    let mailed = null;
    if (channel === 'email') {
      mailed = await sendInviteMail({
        to: inv.email,
        link: actionLink,
        inviter: String(caller?.full_name || caller?.email || ''),
        roleLabel: String(inv.roleLabel || ''),
        company: COMPANY,
        days: 7
      });
      await writeInvite(tenantId, token, {
        ...inv,
        channel,
        state: inv.state === 'accepted' ? 'accepted' : mailed.ok ? 'sent' : 'failed',
        lastEmailAt: mailed.ok ? sentAt : inv.lastEmailAt || null,
        note: mailed.ok ? '' : mailed.reason,
        expiresAt: new Date(Date.now() + 7 * 86400000).toISOString()
      });
    }
    await audit(tenantId, `resend:${token}:${sentAt}`, caller, 'membership.invite_resent', `${inv.email} · ${channel}${mailed ? ' · ' + (mailed.ok ? 'mailed' : mailed.reason) : ''}`, invIdFor(tenantId, token));
    return reply({
      ok: true,
      token,
      channel,
      link: actionLink,
      mailed: mailed ? mailed.ok : false
    });
  }
  // ── create + deliver ───────────────────────────────────────────────────
  const email = String(body?.email || '').trim().toLowerCase();
  const roleId = String(body?.roleId || 'analyst');
  // The role must exist in this company. The screen checks it, but the screen is
  // not the boundary: a caller that skips it would otherwise create an account
  // that can sign in and do nothing. The invitation guard in the database is the
  // second line; this is the one that answers with a clear reason.
  {
    const { data: roleRows } = await svc
      .from('records')
      .select('doc_id, data')
      .eq('tenant_id', tenantId)
      .eq('collection', 'governance_roles');
    const known = (roleRows || []).some((r: any) => {
      const id = r?.data?.data?.id ?? r?.doc_id;
      return String(id) === roleId;
    });
    if (!known) return reply({ error: 'UNKNOWN_ROLE', roleId }, 400);
  }
  const scopeType = String(body?.scopeType || 'tenant');
  const scopeId = body?.scopeId ? String(body.scopeId) : null;
  const fullName = String(body?.name || email.split('@')[0]);
  const expiryDays = Math.min(Math.max(Number(body?.expiryDays) || 7, 1), 30);
  const channel = String(body?.channel || 'email');
  const note = String(body?.note || '');
  const base = String(body?.redirectTo || `${new URL(req.url).origin}`).replace(/\/functions\/v1.*$/, '').replace(/#.*$/, '');
  const redirectTo = `${base}#/set-password`;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return reply({
    error: 'EMAIL_INVALID'
  }, 400);
  if (channel === 'email') {
    const used = await mailSentLastHour(tenantId);
    if (used >= MAIL_PER_HOUR) return reply({
      error: 'MAIL_LIMIT',
      limit: MAIL_PER_HOUR
    }, 429);
  }
  const token = `inv-${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + expiryDays * 86400000).toISOString();
  // 1. The account. A new address gets an invite; an address that already has an
  //    account gets a recovery link, so nobody's password passes through here.
  let authUserId = null;
  let emailSent = false;
  let warning = '';
  let link = '';
  const existing = await svc.from('members').select('id').eq('email', email).maybeSingle();
  const alreadyHasAccount = Boolean(existing.data?.id);
  const inviterLabel = String(body?.inviterName || caller?.full_name || caller?.email || '').trim();
  const roleLabel = String(body?.roleLabel || '').trim();
  if (channel === 'email') {
    // Make the account and its one-time link, send nothing from the mailer,
    // then deliver our own Arabic message through the company sender.
    const gen = await svc.auth.admin.generateLink({
      type: alreadyHasAccount ? 'recovery' : 'invite',
      email,
      options: {
        redirectTo,
        data: {
          full_name: fullName,
          tenant_id: tenantId,
          invited_by: caller.email
        }
      }
    });
    if (gen.error || !gen.data?.properties?.action_link) {
      warning = String(gen.error?.message || 'LINK_FAILED');
      authUserId = existing.data?.id ?? null;
    } else {
      link = gen.data.properties.action_link;
      authUserId = gen.data?.user?.id ?? existing.data?.id ?? null;
      const mail = await sendInviteMail({
        to: email,
        link,
        inviter: inviterLabel,
        roleLabel,
        company: COMPANY,
        days: expiryDays
      });
      emailSent = mail.ok;
      if (!mail.ok) warning = mail.reason;
    }
  } else {
    // Link channel: nothing is mailed. The operator gets one link to hand over
    // however they like (WhatsApp, in person); it is never stored.
    const gen = await svc.auth.admin.generateLink({
      type: alreadyHasAccount ? 'recovery' : 'invite',
      email,
      options: {
        redirectTo,
        data: {
          full_name: fullName,
          tenant_id: tenantId,
          invited_by: caller.email
        }
      }
    });
    if (gen.error) warning = String(gen.error.message || 'LINK_FAILED');
    else {
      link = gen.data?.properties?.action_link || '';
      authUserId = gen.data?.user?.id ?? existing.data?.id ?? null;
      if (!link) warning = 'LINK_EMPTY';
    }
  }
  if (!authUserId && !link) {
    return reply({
      error: 'ACCOUNT_NOT_CREATED',
      detail: warning
    }, 500);
  }
  // 2. The member row the invitee signs in with: their role, their scope, this
  //    tenant. Written here so they land in the right workspace unassisted.
  if (authUserId) {
    const { data: existingMember } = await svc.from('members').select('id, status').eq('id', authUserId).maybeSingle();
    if (!existingMember) {
      const { error: memErr } = await svc.from('members').insert({
        id: authUserId,
        email,
        full_name: fullName,
        role: roleId,
        role_ids: [
          roleId
        ],
        tenant_id: tenantId,
        scope_type: scopeType,
        scope_id: scopeId,
        is_owner: false,
        can_write: [
          'viewer',
          'auditor'
        ].includes(roleId) ? false : true,
        status: 'active'
      });
      if (memErr) return reply({
        error: 'MEMBER_NOT_CREATED',
        detail: memErr.message
      }, 500);
    } else if (existingMember.status !== 'active') {
      await svc.from('members').update({
        status: 'active'
      }).eq('id', authUserId);
    }
  }
  // 3. The invitation record: channel, real state, who sent it and when.
  const state = channel === 'email' ? emailSent ? 'sent' : 'failed' : link ? 'sent' : 'failed';
  const payload = {
    id: token,
    token,
    email,
    name: fullName,
    roleId,
    scopeType,
    scopeId,
    channel,
    state,
    status: state,
    sentAt: now.toISOString(),
    lastSentAt: now.toISOString(),
    lastEmailAt: channel === 'email' && emailSent ? now.toISOString() : null,
    sends: 1,
    expiresAt,
    invitedBy: caller.email,
    authUserId,
    emailSent,
    hasPassword: false,
    note: warning,
    invitationNote: note,
    tenantId
  };
  const { error: insErr } = await writeInvite(tenantId, token, payload);
  if (insErr) return reply({
    error: 'INVITE_NOT_RECORDED',
    detail: insErr.message
  }, 500);
  await audit(tenantId, `invite:${token}`, caller, 'membership.invite', `${email} · ${roleId} · ${scopeType}${scopeId ? ':' + scopeId : ''} · ${channel} · ${state}`, invIdFor(tenantId, token));
  return reply({
    token,
    state,
    channel,
    emailSent,
    link,
    warning,
    expiresAt,
    email,
    roleId,
    scopeType,
    scopeId,
    authUserId,
    inviteId: invIdFor(tenantId, token)
  });
});
