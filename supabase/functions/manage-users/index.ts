// Account management for Raider Hoops. Admins and coaches call it from Settings → Users.
// Logins are usernames; Supabase Auth needs an email, so each username maps to <username>@<DOMAIN> (never emailed).
import { createClient } from 'npm:@supabase/supabase-js@2';

const DOMAIN = 'users.raider-hoops.app';
const ROLES = ['admin', 'coach', 'player', 'parent'];
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (msg: string, status = 400) => json({ error: msg }, status);

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

type NewUser = { username: string; password: string; role: string; display_name?: string; player_id?: string | null };

function cleanName(u: string) {
  const n = String(u || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(n)) throw new Error(`"${u}" isn't a valid username (3–32 letters, numbers, . _ -)`);
  return n;
}
function checkPassword(p: string) {
  if (typeof p !== 'string' || p.length < 6) throw new Error('Passwords need at least 6 characters');
}

async function createOne(u: NewUser) {
  const username = cleanName(u.username);
  checkPassword(u.password);
  if (!ROLES.includes(u.role)) throw new Error(`Unknown role ${u.role}`);
  const { data, error } = await admin.auth.admin.createUser({ email: `${username}@${DOMAIN}`, password: u.password, email_confirm: true, user_metadata: { username } });
  if (error) throw new Error(/already/i.test(error.message) ? `${username} is already taken` : error.message);
  const row = { id: data.user.id, username, role: u.role, display_name: u.display_name || '', player_id: u.player_id || null };
  const { error: pe } = await admin.from('profiles').insert(row);
  if (pe) {
    await admin.auth.admin.deleteUser(data.user.id);
    throw new Error(pe.message);
  }
  return row;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const body = await req.json();
    const action = body.action as string;

    // One-time setup: the very first account becomes the admin.
    if (action === 'setup') {
      const { count } = await admin.from('profiles').select('id', { count: 'exact', head: true });
      if ((count ?? 0) > 0) return fail('Setup is already done', 403);
      return json({ user: await createOne({ username: body.username, password: body.password, role: 'admin', display_name: body.display_name || 'Admin' }) });
    }

    // Everything else: caller must be signed in as admin or coach.
    const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
    const { data: who } = await admin.auth.getUser(token);
    if (!who?.user) return fail('Not signed in', 401);
    const { data: me } = await admin.from('profiles').select('*').eq('id', who.user.id).single();
    if (!me || !['admin', 'coach'].includes(me.role)) return fail('Only the admin and coaches can manage users', 403);
    const isAdmin = me.role === 'admin';

    const target = async (id: string) => {
      const { data: t } = await admin.from('profiles').select('*').eq('id', id).single();
      if (!t) throw new Error('User not found');
      if (t.role === 'admin' && !isAdmin) throw new Error('Only the admin can change the admin account');
      return t;
    };

    switch (action) {
      case 'list': {
        const { data, error } = await admin.from('profiles').select('id, username, role, display_name, player_id, created_at').order('username');
        if (error) throw error;
        return json({ users: data, me: me.id });
      }
      case 'create': {
        if (body.role === 'admin' && !isAdmin) return fail('Only the admin can create another admin', 403);
        return json({ user: await createOne(body) });
      }
      case 'bulk_create': {
        const made: unknown[] = [];
        const errors: string[] = [];
        for (const u of body.users as NewUser[]) {
          if (u.role === 'admin' && !isAdmin) { errors.push(`${u.username}: only the admin can create an admin`); continue; }
          try { made.push(await createOne(u)); } catch (e) { errors.push(`${u.username}: ${(e as Error).message}`); }
        }
        return json({ users: made, errors });
      }
      case 'set_password': {
        await target(body.id);
        checkPassword(body.password);
        const { error } = await admin.auth.admin.updateUserById(body.id, { password: body.password });
        if (error) throw error;
        return json({ ok: true });
      }
      case 'update': {
        const t = await target(body.id);
        const patch: Record<string, unknown> = {};
        if (body.display_name !== undefined) patch.display_name = String(body.display_name);
        if (body.player_id !== undefined) patch.player_id = body.player_id || null;
        if (body.username !== undefined) {
          const username = cleanName(body.username);
          const { error } = await admin.auth.admin.updateUserById(body.id, { email: `${username}@${DOMAIN}`, email_confirm: true });
          if (error) throw new Error(/already/i.test(error.message) ? `${username} is already taken` : error.message);
          patch.username = username;
        }
        if (body.role !== undefined) {
          if (!ROLES.includes(body.role)) throw new Error('Unknown role');
          if (body.role === 'admin' && !isAdmin) throw new Error('Only the admin can make someone an admin');
          if (t.id === me.id && body.role !== me.role) throw new Error("You can't change your own role");
          patch.role = body.role;
        }
        const { error } = await admin.from('profiles').update(patch).eq('id', body.id);
        if (error) throw error;
        return json({ ok: true });
      }
      case 'delete': {
        if (body.id === me.id) return fail("You can't delete your own account");
        await target(body.id);
        const { error } = await admin.auth.admin.deleteUser(body.id);
        if (error) throw error;
        return json({ ok: true });
      }
      default:
        return fail('Unknown action');
    }
  } catch (e) {
    return fail((e as Error).message || 'Something went wrong');
  }
});
