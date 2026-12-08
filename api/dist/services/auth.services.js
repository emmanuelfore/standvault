"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const db_1 = require("../db");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const crypto_1 = __importDefault(require("crypto"));
const supabase_1 = require("../lib/supabase");
const client_1 = require("@prisma/client");
const signupProjectName = (value) => typeof value === 'string' ? value.trim().slice(0, 120) : '';
class AuthService {
    static async signup(email, password, organization, redirectTo) {
        const duplicateAccount = { status: 409, message: 'An account already exists for this email. Sign in or reset your password.' };
        if (await db_1.prisma.users.findUnique({ where: { email }, select: { id: true } }))
            throw duplicateAccount;
        const { data, error } = await supabase_1.supabasePublic.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: redirectTo, data: { standvault_signup_organization: organization } }
        });
        if (error?.code === 'user_already_exists' || error?.code === 'email_exists' || data?.user?.identities?.length === 0) {
            throw duplicateAccount;
        }
        if (error) {
            throw { status: error.status && error.status < 500 ? error.status : 502, message: error.message };
        }
        return data.user?.id;
    }
    static async provisionSignupAccount(authUser, email, organization) {
        if (!authUser?.email_confirmed_at || authUser.email?.toLowerCase() !== email) {
            throw { status: 401, message: 'Invalid email or password' };
        }
        const existing = await db_1.prisma.users.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
        if (existing?.email === email)
            return existing;
        if (existing) {
            throw { status: 409, message: 'Your sign-in is valid, but your StandVault profile needs to be updated. Contact support.' };
        }
        const projectName = signupProjectName(authUser.user_metadata.standvault_signup_organization) || signupProjectName(organization);
        if (!projectName) {
            throw {
                status: 409,
                code: 'WORKSPACE_SETUP_REQUIRED',
                message: 'Your password is correct. Sign in on the admin site and enter your organization name to set up your workspace.'
            };
        }
        try {
            return await db_1.prisma.users.create({
                data: {
                    id: authUser.id,
                    email,
                    role: 'PROJECT_ADMIN',
                    admin_assignments: {
                        create: {
                            project: {
                                create: {
                                    name: projectName,
                                    configs: {
                                        create: {
                                            version: 1,
                                            currency: 'USD',
                                            deposit_pct: 10,
                                            instalments_max: 24,
                                            interest_rate: 0,
                                            penalty_rate: 2
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            });
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                const existing = await db_1.prisma.users.findUnique({ where: { email } });
                if (existing?.id === authUser.id)
                    return existing;
                throw { status: 409, message: 'An account already uses this email.' };
            }
            throw error;
        }
    }
    static async bootstrapLegacyUserToSupabase(email, password) {
        const existingUser = await (0, supabase_1.findSupabaseAuthUserByEmail)(email);
        if (existingUser) {
            const { error: updateError } = await supabase_1.supabaseAdmin.auth.admin.updateUserById(existingUser.id, {
                password,
                email_confirm: true
            });
            if (updateError) {
                throw { status: 500, message: `Unable to sync Supabase Auth password: ${updateError.message}` };
            }
            return;
        }
        const { error: createError } = await supabase_1.supabaseAdmin.auth.admin.createUser({
            email,
            password,
            email_confirm: true
        });
        if (createError) {
            throw { status: 500, message: `Unable to create Supabase Auth user: ${createError.message}` };
        }
    }
    static async login(identifier, password, organization, audience) {
        let normalizedEmail = identifier.trim().toLowerCase();
        // Check if identifier is an email. If not, treat as National ID
        if (!normalizedEmail.includes('@')) {
            const buyer = await db_1.prisma.buyers.findFirst({
                where: { id_number: identifier.trim() },
                include: { user: true }
            });
            if (buyer && buyer.user) {
                normalizedEmail = buyer.user.email.toLowerCase();
            }
            else {
                throw { status: 401, message: 'Invalid identifier or password' };
            }
        }
        let user = await db_1.prisma.users.findUnique({ where: { email: normalizedEmail } });
        if (user && user.is_active === false) {
            throw { status: 403, message: 'Your account has been deactivated. Contact your administrator.' };
        }
        let signInResponse = await supabase_1.supabasePublic.auth.signInWithPassword({
            email: normalizedEmail,
            password
        });
        if (signInResponse.error || !signInResponse.data.session) {
            if (!user?.password_hash) {
                if (!user && signInResponse.error?.code === 'email_not_confirmed') {
                    throw { status: 403, message: 'Confirm your email before signing in.' };
                }
                throw { status: 401, message: 'Invalid email or password' };
            }
            const isLegacyPasswordValid = await bcryptjs_1.default.compare(password, user.password_hash);
            if (!isLegacyPasswordValid) {
                throw { status: 401, message: 'Invalid email or password' };
            }
            await this.bootstrapLegacyUserToSupabase(normalizedEmail, password);
            signInResponse = await supabase_1.supabasePublic.auth.signInWithPassword({
                email: normalizedEmail,
                password
            });
            if (signInResponse.error || !signInResponse.data.session) {
                throw { status: 401, message: 'Invalid email or password' };
            }
        }
        if (audience === 'buyer' && user?.role !== 'BUYER') {
            if (user || signupProjectName(signInResponse.data.user?.user_metadata.standvault_signup_organization)) {
                throw { status: 403, message: 'Use Admin sign-in for your developer account.' };
            }
            throw { status: 403, message: 'This email has no buyer profile. Ask your developer to set up buyer access.' };
        }
        if (audience === 'admin' && user?.role === 'BUYER') {
            throw { status: 403, message: 'Use Buyer Portal sign-in for your purchase account.' };
        }
        user ??= await this.provisionSignupAccount(signInResponse.data.user, normalizedEmail, organization);
        let buyerId = null;
        if (user.role === 'BUYER') {
            const buyer = await db_1.prisma.buyers.findFirst({ where: { user_id: user.id } });
            buyerId = buyer?.id || null;
        }
        return {
            token: signInResponse.data.session.access_token,
            refreshToken: signInResponse.data.session.refresh_token,
            user: {
                id: user.id,
                email: user.email,
                role: user.role,
                buyerId
            }
        };
    }
    static async forgotPassword(email, redirectTo, audience) {
        const normalizedEmail = email.trim().toLowerCase();
        const user = await db_1.prisma.users.findUnique({ where: { email: normalizedEmail } });
        if (audience === 'admin' && user?.role === 'BUYER') {
            throw { status: 403, message: 'Use the Buyer Portal to reset the password for this purchase account.' };
        }
        if (audience === 'buyer' && user?.role !== 'BUYER') {
            throw {
                status: user ? 403 : 404,
                message: user ? 'Use Admin sign-in to reset the password for this developer account.' : 'No buyer account was found. Ask your developer to set up buyer access.'
            };
        }
        if (user) {
            const { error: createError } = await supabase_1.supabaseAdmin.auth.admin.createUser({
                email: normalizedEmail,
                email_confirm: true,
                ...(user.password_hash
                    ? { password_hash: user.password_hash }
                    : { password: `${crypto_1.default.randomUUID()}!Aa1` })
            });
            if (createError && createError.code !== 'email_exists' && createError.code !== 'user_already_exists') {
                throw { status: 500, message: `Unable to provision Supabase Auth user: ${createError.message}` };
            }
        }
        else {
            // New registrations can exist in Auth before the first sign-in provisions a workspace.
            const perPage = 100;
            for (let page = 1;; page++) {
                const { data, error } = await supabase_1.supabaseAdmin.auth.admin.listUsers({ page, perPage });
                if (error)
                    throw { status: 502, message: 'Could not check for the account. Please try again.' };
                if (data.users.some((account) => account.email?.toLowerCase() === normalizedEmail))
                    break;
                if (data.users.length < perPage) {
                    throw { status: 404, message: 'No account was found for this email address.' };
                }
            }
        }
        const { error: resetError } = await supabase_1.supabasePublic.auth.resetPasswordForEmail(normalizedEmail, {
            redirectTo: redirectTo || `${(process.env.PORTAL_URL || 'http://localhost:5184/portal').replace(/\/$/, '')}/reset-password`
        });
        if (resetError) {
            if (resetError.status === 429) {
                throw { status: 429, message: 'Please wait a minute before requesting another reset email.' };
            }
            throw { status: 502, message: 'Could not send the reset email. Please try again.' };
        }
    }
    static async syncExistingUsersToSupabase(redirectTo) {
        const localUsers = await db_1.prisma.users.findMany({
            orderBy: { created_at: 'asc' }
        });
        const existingUsersList = await (0, supabase_1.listAllSupabaseAuthUsers)();
        const existingEmails = new Set(existingUsersList.map((user) => user.email?.toLowerCase()).filter(Boolean));
        const results = [];
        for (const localUser of localUsers) {
            const email = localUser.email.toLowerCase();
            if (existingEmails.has(email)) {
                results.push({ email, status: 'already_exists' });
                continue;
            }
            const { data, error: inviteError } = await supabase_1.supabaseAdmin.auth.admin.inviteUserByEmail(email, {
                redirectTo
            });
            if (inviteError) {
                results.push({ email, status: 'failed', error: inviteError.message });
                continue;
            }
            results.push({
                email,
                status: 'invited',
                supabase_user_id: data.user?.id || null
            });
        }
        return {
            total: localUsers.length,
            invited: results.filter((result) => result.status === 'invited').length,
            already_exists: results.filter((result) => result.status === 'already_exists').length,
            failed: results.filter((result) => result.status === 'failed').length,
            results
        };
    }
    static async consumeTokenAndUpdatePassword(tokenType, token, newPassword, invalidMessage) {
        const allTokens = await db_1.prisma.tokens.findMany({
            where: {
                type: tokenType,
                used_at: null,
                expires_at: { gt: new Date() }
            }
        });
        let validTokenRecord = null;
        for (const record of allTokens) {
            if (await bcryptjs_1.default.compare(token, record.token_hash)) {
                validTokenRecord = record;
                break;
            }
        }
        if (!validTokenRecord) {
            throw { status: 400, message: invalidMessage };
        }
        const newPasswordHash = await bcryptjs_1.default.hash(newPassword, 12);
        const updatedUser = await db_1.prisma.$transaction(async (tx) => {
            const claimed = await tx.tokens.updateMany({
                where: { id: validTokenRecord.id, used_at: null },
                data: { used_at: new Date() }
            });
            if (claimed.count === 0) {
                throw { status: 400, message: invalidMessage };
            }
            return await tx.users.update({
                where: { id: validTokenRecord.user_id },
                data: { password_hash: newPasswordHash, updated_at: new Date() },
                select: { id: true, email: true }
            });
        });
        if (updatedUser?.email) {
            await this.bootstrapLegacyUserToSupabase(updatedUser.email, newPassword);
        }
    }
    static async resetPassword(token, newPassword) {
        await this.consumeTokenAndUpdatePassword('PASSWORD_RESET', token, newPassword, 'Invalid or expired token');
    }
    static async setPassword(token, newPassword) {
        await this.consumeTokenAndUpdatePassword('INVITATION', token, newPassword, 'Invalid or expired invitation token');
    }
    static async changePassword(userId, email, currentPassword, newPassword) {
        const normalizedEmail = email.trim().toLowerCase();
        const user = await db_1.prisma.users.findUnique({ where: { id: userId } });
        if (!user) {
            throw { status: 404, message: 'Account not found.' };
        }
        // Verify current password against Supabase Auth or legacy bcrypt hash
        const signInCheck = await supabase_1.supabasePublic.auth.signInWithPassword({
            email: normalizedEmail,
            password: currentPassword,
        });
        if (signInCheck.error) {
            const legacyValid = user.password_hash ? await bcryptjs_1.default.compare(currentPassword, user.password_hash) : false;
            if (!legacyValid) {
                throw { status: 400, message: 'Current password is incorrect.' };
            }
        }
        const newPasswordHash = await bcryptjs_1.default.hash(newPassword, 12);
        await this.bootstrapLegacyUserToSupabase(normalizedEmail, newPassword);
        await db_1.prisma.users.update({
            where: { id: userId },
            data: { password_hash: newPasswordHash, updated_at: new Date() },
        });
    }
}
exports.AuthService = AuthService;
