"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const buyer_services_1 = require("../services/buyer.services");
const zod_1 = require("zod");
const auth_1 = require("../middlewares/auth");
const rbac_1 = require("../middlewares/rbac");
const schedule_services_1 = require("../services/schedule.services");
const ledger_services_1 = require("../services/ledger.services");
const pop_services_1 = require("../services/pop.services");
const penalty_services_1 = require("../services/penalty.services");
const document_services_1 = require("../services/document.services");
const router = (0, express_1.Router)();
router.use(auth_1.authMiddleware);
router.use('/:buyer_id', rbac_1.requireBuyerIsolation);
router.get('/:buyer_id/dashboard', async (req, res, next) => {
    try {
        const data = await buyer_services_1.BuyerService.getDashboardData(req.params.buyer_id);
        res.json(data);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:buyer_id', async (req, res, next) => {
    try {
        const buyer = await buyer_services_1.BuyerService.getBuyer(req.params.buyer_id, {
            includeSchedule: req.query.includeSchedule !== 'false',
            primarySchedule: req.query.primarySchedule === 'true',
        });
        if (!buyer)
            return next({ status: 404, message: 'Buyer not found' });
        res.json(buyer);
    }
    catch (err) {
        next(err);
    }
});
const httpUrl = zod_1.z.url({ protocol: /^https?$/ });
const validDateString = zod_1.z.string().refine((val) => !Number.isNaN(new Date(val).getTime()), 'Invalid date');
router.patch('/:buyer_id/details', (0, rbac_1.requireBuyerOrProjectPermission)('buyers:manage'), async (req, res, next) => {
    try {
        const isAdmin = req.user?.role === 'SYSTEM_ADMIN' || req.user?.role === 'PROJECT_ADMIN';
        const schema = zod_1.z.object({
            first_name: zod_1.z.string().optional(),
            last_name: zod_1.z.string().optional(),
            id_number: zod_1.z.string().optional(),
            phone_number: zod_1.z.string().optional(),
            allocation_date: validDateString.optional()
        });
        const parsed = schema.parse(req.body);
        if (!isAdmin) {
            delete parsed.allocation_date;
        }
        const updated = await buyer_services_1.BuyerService.updateBuyerDetails(req.params.buyer_id, parsed);
        res.json(updated);
    }
    catch (err) {
        next(err);
    }
});
router.patch('/:buyer_id/account', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('buyers:manage'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            email: zod_1.z.string().email()
        });
        const parsed = schema.parse(req.body);
        const updated = await buyer_services_1.BuyerService.updateBuyerAccount(req.params.buyer_id, parsed);
        res.json(updated);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:buyer_id/schedule', async (req, res, next) => {
    try {
        const schedule = await schedule_services_1.ScheduleService.getSchedule(req.params.buyer_id);
        if (!schedule)
            return next({ status: 404, message: 'Schedule not found' });
        res.json(schedule);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:buyer_id/schedule', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('buyers:manage'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            start_date: zod_1.z.string().optional(),
            deposit_date: zod_1.z.string().optional(),
            customDeposit: zod_1.z.number().nonnegative().optional(),
            customInstalments: zod_1.z.number().int().positive().optional()
        });
        const { start_date, deposit_date, customDeposit, customInstalments } = schema.parse(req.body);
        const schedule = await schedule_services_1.ScheduleService.initializeSchedule(req.params.buyer_id, {
            startDate: start_date ? new Date(start_date) : undefined,
            depositDate: deposit_date ? new Date(deposit_date) : undefined,
            customInstalments,
            customDepositAmount: customDeposit
        });
        res.status(201).json(schedule);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:buyer_id/balance', async (req, res, next) => {
    try {
        const balance = await schedule_services_1.ScheduleService.getBalance(req.params.buyer_id);
        res.json(balance);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:buyer_id/balance/breakdown', async (req, res, next) => {
    try {
        const breakdown = await schedule_services_1.ScheduleService.getBalanceBreakdown(req.params.buyer_id);
        res.json(breakdown);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:buyer_id/ledger', async (req, res, next) => {
    try {
        const ledger = await ledger_services_1.LedgerService.getLedger(req.params.buyer_id);
        res.json(ledger);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:buyer_id/ledger/payments', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('payments:record'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            amount: zod_1.z.number().positive(),
            description: zod_1.z.string().optional(),
            effective_date: validDateString,
            file_url: httpUrl.optional(),
            allocation_type: zod_1.z.enum(['STAND', 'FEE']).optional(),
            allocation_target_id: zod_1.z.string().optional(),
            payment_method: zod_1.z.string().optional(),
            reference: zod_1.z.string().optional()
        });
        const parsed = schema.parse(req.body);
        const entry = await ledger_services_1.LedgerService.addPayment(req.params.buyer_id, parsed, req.user.userId);
        res.status(201).json(entry);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:buyer_id/ledger/reversals', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('payments:record'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            amount: zod_1.z.number().positive(),
            description: zod_1.z.string().min(1),
            effective_date: validDateString,
            reverses_id: zod_1.z.string()
        });
        const parsed = schema.parse(req.body);
        const entry = await ledger_services_1.LedgerService.addReversal(req.params.buyer_id, parsed, req.user.userId);
        res.status(201).json(entry);
    }
    catch (err) {
        next(err);
    }
});
router.delete('/:buyer_id/ledger/:entry_id', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
    try {
        // Ledger entries are immutable by design: deletions are always rejected
        // with 409. entry_id is acknowledged here for audit clarity.
        await ledger_services_1.LedgerService.deletePayment();
        // Should never resolve, but respond explicitly if policy ever changes.
        res.status(204).send();
    }
    catch (err) {
        next(err);
    }
});
router.post('/:buyer_id/ledger/fees', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('fees:manage'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            amount: zod_1.z.number().positive(),
            description: zod_1.z.string().min(1),
            effective_date: zod_1.z.string()
        });
        const parsed = schema.parse(req.body);
        const entry = await ledger_services_1.LedgerService.addCharge(req.params.buyer_id, parsed, req.user.userId);
        res.status(201).json(entry);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:buyer_id/penalty/calculate', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('fees:manage'), async (req, res, next) => {
    try {
        const result = await penalty_services_1.PenaltyService.calculatePenalty(req.params.buyer_id);
        res.json(result);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:buyer_id/penalty/:calc_id/approve', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('fees:manage'), async (req, res, next) => {
    try {
        const entry = await penalty_services_1.PenaltyService.approvePenalty(req.params.calc_id, req.user.userId, req.params.buyer_id);
        res.json(entry);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:buyer_id/pop', async (req, res, next) => {
    try {
        const submissions = await pop_services_1.PopService.listBuyerSubmissions(req.params.buyer_id);
        res.json(submissions);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:buyer_id/pop', async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            amount: zod_1.z.number().positive(),
            payment_date: validDateString,
            file_url: httpUrl,
            payment_method: zod_1.z.string().optional(),
            reference_number: zod_1.z.string().optional(),
            notes: zod_1.z.string().optional(),
            allocation_type: zod_1.z.enum(['STAND', 'FEE']).optional(),
            allocation_target_id: zod_1.z.string().nullable().optional()
        });
        const parsed = schema.parse(req.body);
        const submission = await pop_services_1.PopService.submitPop(req.params.buyer_id, parsed);
        res.status(201).json(submission);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:buyer_id/documents', async (req, res, next) => {
    try {
        const docs = await document_services_1.DocumentService.listDocuments(req.params.buyer_id);
        res.json(docs);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:buyer_id/documents/balance-confirmation', async (req, res, next) => {
    try {
        const breakdown = await schedule_services_1.ScheduleService.getBalanceBreakdown(req.params.buyer_id);
        const letter = {
            title: 'Balance Confirmation Letter',
            issued_on: new Date().toISOString(),
            breakdown
        };
        res.json(letter);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:buyer_id/documents', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('buyers:manage'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            title: zod_1.z.string().min(1),
            document_type: zod_1.z.string().min(1),
            file_url: httpUrl
        });
        const parsed = schema.parse(req.body);
        const doc = await document_services_1.DocumentService.uploadDocument(req.params.buyer_id, parsed, req.user.userId);
        res.status(201).json(doc);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:buyer_id/password', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('buyers:reset_password'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            password: zod_1.z
                .string()
                .min(8, 'Use at least 8 characters.')
                .refine((p) => Buffer.byteLength(p) <= 72, 'Use a password that fits within 72 UTF-8 bytes.')
        });
        const { password } = schema.parse(req.body);
        const result = await buyer_services_1.BuyerService.updateBuyerPassword(req.params.buyer_id, password);
        res.json(result);
    }
    catch (err) {
        next(err);
    }
});
router.delete('/:buyer_id', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('buyers:delete'), async (req, res, next) => {
    try {
        const result = await buyer_services_1.BuyerService.deletePurchaserAccount(req.params.buyer_id);
        res.json(result);
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
