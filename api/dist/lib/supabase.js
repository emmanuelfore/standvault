"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.supabaseProjectUrl = exports.supabaseAdmin = exports.supabasePublic = void 0;
exports.listAllSupabaseAuthUsers = listAllSupabaseAuthUsers;
exports.findSupabaseAuthUserByEmail = findSupabaseAuthUserByEmail;
const supabase_js_1 = require("@supabase/supabase-js");
const supabaseUrl = process.env.SUPABASE_URL || 'https://nketkjsouszbwytrsbts.supabase.co';
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || '';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
if (!supabaseAnonKey || !supabaseServiceRoleKey) {
    console.warn('Supabase auth keys are missing. Auth flows will not work until SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are set.');
}
exports.supabasePublic = (0, supabase_js_1.createClient)(supabaseUrl, supabaseAnonKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});
exports.supabaseAdmin = (0, supabase_js_1.createClient)(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});
exports.supabaseProjectUrl = supabaseUrl;
async function listAllSupabaseAuthUsers(perPage = 1000) {
    const allUsers = [];
    for (let page = 1;; page++) {
        const { data, error } = await exports.supabaseAdmin.auth.admin.listUsers({ page, perPage });
        if (error) {
            throw { status: 500, message: `Unable to query Supabase Auth users: ${error.message}` };
        }
        const batch = data?.users || [];
        allUsers.push(...batch);
        if (batch.length < perPage)
            break;
    }
    return allUsers;
}
async function findSupabaseAuthUserByEmail(email, perPage = 1000) {
    const target = email.trim().toLowerCase();
    for (let page = 1;; page++) {
        const { data, error } = await exports.supabaseAdmin.auth.admin.listUsers({ page, perPage });
        if (error) {
            throw { status: 500, message: `Unable to query Supabase Auth users: ${error.message}` };
        }
        const batch = data?.users || [];
        const match = batch.find((u) => u.email?.toLowerCase() === target);
        if (match)
            return match;
        if (batch.length < perPage)
            return null;
    }
}
