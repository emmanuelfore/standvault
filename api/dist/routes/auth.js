"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_services_1 = require("../services/auth.services");
const zod_1 = require("zod");
const auth_1 = require("../middlewares/auth");
const rbac_1 = require("../middlewares/rbac");
const db_1 = require("../db");
const router = (0, express_1.Router)();
router.post('/signup', async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            organization: zod_1.z.string().trim().min(1, 'Enter your organization name.').max(120, 'Use 120 characters or fewer.'),
            email: zod_1.z.string().trim().toLowerCase().max(254, 'Use 254 characters or fewer.')
                .pipe(zod_1.z.email('Enter a valid work email.')),
            password: zod_1.z.string().min(8, 'Use at least 8 characters.')
                .refine((password) => Buffer.byteLength(password) <= 72, 'Use a password that fits within 72 UTF-8 bytes.'),
            // Earlier builds did not send a confirmation field. Compare it when supplied.
            confirmPassword: zod_1.z.string().min(1, 'Re-enter your password.').optional(),
            redirectTo: zod_1.z.url({ protocol: /^https?$/ }).refine((value) => {
                if (!URL.canParse(value))
                    return false;
                const url = new URL(value);
                return url.pathname === '/admin/login' && !url.search && !url.hash && !url.username && !url.password;
            }, 'The confirmation redirect must point to the admin sign-in page.')
        }).refine(({ password, confirmPassword }) => confirmPassword === undefined || password === confirmPassword, {
            path: ['confirmPassword'],
            message: 'Passwords must match.'
        });
        const { organization, email, password, redirectTo } = schema.parse(req.body);
        const signupId = await auth_services_1.AuthService.signup(email, password, organization, redirectTo);
        if (signupId) {
            await db_1.prisma.platform_activity.upsert({
                where: { id: signupId },
                create: { id: signupId, kind: 'signup_requested', email, organization },
                update: {},
            }).catch(() => console.error('Could not record the signup activity.'));
        }
        res.status(202).json({ message: 'Check your email for a confirmation link.' });
    }
    catch (error) {
        if (error instanceof zod_1.z.ZodError) {
            const fieldMessages = {
                organization: 'Enter your organization name.',
                email: 'Enter a valid work email.',
                password: 'Enter a password of at least 8 characters and no more than 72 bytes.',
                confirmPassword: 'Re-enter your password exactly as you entered it above.',
                redirectTo: 'Reload the sign-up page and try again.'
            };
            const messages = [...new Set(error.issues.map((issue) => (issue.code === 'invalid_type' || issue.path[0] === 'redirectTo'
                    ? fieldMessages[String(issue.path[0])] || 'Complete the required sign-up fields.'
                    : issue.message)))];
            return res.status(400).json({ error: messages[0], details: messages });
        }
        next(error);
    }
});
router.post('/login', async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            identifier: zod_1.z.string(),
            password: zod_1.z.string(),
            audience: zod_1.z.enum(['admin', 'buyer']).optional(),
            organization: zod_1.z.string().trim().min(1, 'Enter your organization name.').max(120).optional()
        });
        const parsed = schema.parse(req.body);
        const result = await auth_services_1.AuthService.login(parsed.identifier, parsed.password, parsed.organization, parsed.audience);
        await db_1.prisma.platform_activity.create({
            data: { kind: result.user.role === 'BUYER' ? 'buyer_sign_in' : 'admin_sign_in' },
        }).catch(() => console.error('Could not record the sign-in activity.'));
        res.json(result);
    }
    catch (error) {
        if (error?.code === 'WORKSPACE_SETUP_REQUIRED') {
            return res.status(409).json({
                code: error.code,
                details: error.code,
                error: 'Your sign-in was verified. Enter your organization name to finish setting up your workspace.'
            });
        }
        if (error instanceof zod_1.z.ZodError) {
            return next({ status: 400, message: error.issues.some((issue) => issue.path[0] === 'organization')
                    ? 'Enter an organization name of up to 120 characters.' : 'Invalid input' });
        }
        next(error);
    }
});
router.post('/logout', auth_1.authMiddleware, (req, res) => {
    // Client-side logout handles token deletion, optional server-side blacklist
    res.json({ message: 'Logged out successfully' });
});
router.get('/me', auth_1.authMiddleware, (req, res) => {
    res.json({ user: req.user });
});
router.post('/change-password', auth_1.authMiddleware, async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            currentPassword: zod_1.z.string().min(1, 'Enter your current password.'),
            newPassword: passwordPolicySchema,
        });
        const parsed = schema.parse(req.body);
        await auth_services_1.AuthService.changePassword(req.user.userId, req.user.email, parsed.currentPassword, parsed.newPassword);
        res.json({ message: 'Password updated successfully.' });
    }
    catch (error) {
        if (error instanceof zod_1.z.ZodError) {
            return next({ status: 400, message: error.issues[0]?.message || 'Invalid input' });
        }
        next(error);
    }
});
const forgotPasswordAttempts = new Map();
const FORGOT_WINDOW_MS = 10 * 60 * 1000;
const FORGOT_MAX_ATTEMPTS = 10;
const forgotPasswordRateLimit = (req, res, next) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const recent = (forgotPasswordAttempts.get(key) || []).filter((ts) => now - ts < FORGOT_WINDOW_MS);
    if (recent.length >= FORGOT_MAX_ATTEMPTS) {
        return res.status(429).json({ error: 'Too many password reset requests. Please wait a few minutes and try again.' });
    }
    recent.push(now);
    forgotPasswordAttempts.set(key, recent);
    next();
};
const httpUrlSchema = zod_1.z.url({ protocol: /^https?$/ });
const passwordPolicySchema = zod_1.z
    .string()
    .min(8, 'Use at least 8 characters.')
    .refine((password) => Buffer.byteLength(password) <= 72, 'Use a password that fits within 72 UTF-8 bytes.');
router.post('/forgot-password', forgotPasswordRateLimit, async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            email: zod_1.z.string().email(),
            audience: zod_1.z.enum(['admin', 'buyer']).optional(),
            redirectTo: httpUrlSchema.optional()
        });
        const parsed = schema.parse(req.body);
        await auth_services_1.AuthService.forgotPassword(parsed.email, parsed.redirectTo, parsed.audience);
        res.json({ message: 'A password reset email was sent.' });
    }
    catch (error) {
        next(error);
    }
});
router.post('/reset-password', async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            token: zod_1.z.string().min(1),
            newPassword: passwordPolicySchema
        });
        const parsed = schema.parse(req.body);
        await auth_services_1.AuthService.resetPassword(parsed.token, parsed.newPassword);
        res.json({ message: 'Password reset successfully' });
    }
    catch (error) {
        if (error instanceof zod_1.z.ZodError) {
            return next({ status: 400, message: error.issues[0]?.message || 'Invalid input' });
        }
        next(error);
    }
});
router.post('/set-password', async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            token: zod_1.z.string().min(1),
            newPassword: passwordPolicySchema
        });
        const parsed = schema.parse(req.body);
        await auth_services_1.AuthService.setPassword(parsed.token, parsed.newPassword);
        res.json({ message: 'Password set successfully' });
    }
    catch (error) {
        if (error instanceof zod_1.z.ZodError) {
            return next({ status: 400, message: error.issues[0]?.message || 'Invalid input' });
        }
        next(error);
    }
});
router.post('/sync-supabase-users', auth_1.authMiddleware, (0, rbac_1.requireRole)(['SYSTEM_ADMIN']), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            redirectTo: httpUrlSchema.optional()
        });
        const parsed = schema.parse(req.body || {});
        const result = await auth_services_1.AuthService.syncExistingUsersToSupabase(parsed.redirectTo || `${process.env.PORTAL_URL || 'http://localhost:5174'}/set-password`);
        res.json(result);
    }
    catch (error) {
        if (error instanceof zod_1.z.ZodError) {
            return next({ status: 400, message: 'Invalid input' });
        }
        next(error);
    }
});
exports.default = router;
