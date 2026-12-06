import { createClient, type User } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL || 'https://nketkjsouszbwytrsbts.supabase.co';
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || '';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

if (!supabaseAnonKey || !supabaseServiceRoleKey) {
  console.warn('Supabase auth keys are missing. Auth flows will not work until SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are set.');
}

export const supabasePublic = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

export const supabaseProjectUrl = supabaseUrl;

export async function listAllSupabaseAuthUsers(perPage = 1000): Promise<User[]> {
  const allUsers: User[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw { status: 500, message: `Unable to query Supabase Auth users: ${error.message}` };
    }
    const batch = data?.users || [];
    allUsers.push(...batch);
    if (batch.length < perPage) break;
  }
  return allUsers;
}

export async function findSupabaseAuthUserByEmail(email: string, perPage = 1000): Promise<User | null> {
  const target = email.trim().toLowerCase();
  for (let page = 1; ; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw { status: 500, message: `Unable to query Supabase Auth users: ${error.message}` };
    }
    const batch = data?.users || [];
    const match = batch.find((u) => u.email?.toLowerCase() === target);
    if (match) return match;
    if (batch.length < perPage) return null;
  }
}
