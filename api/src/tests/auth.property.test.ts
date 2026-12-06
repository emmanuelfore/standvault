// Feature: stand-vault, Property 1: Valid credentials authenticate; invalid credentials are rejected
// Feature: stand-vault, Property 2: Password reset link is single-use
// Feature: stand-vault, Property 3: Invitation token is single-use

import { describe, it, expect, vi, beforeEach } from 'vitest';
import fc from 'fast-check';
import { AuthService } from '../services/auth.services';
import { prisma } from '../db';
import { supabaseAdmin, supabasePublic } from '../lib/supabase';

vi.mock('../lib/supabase', () => ({
  supabaseAdmin: { auth: { admin: { createUser: vi.fn(), listUsers: vi.fn(), updateUserById: vi.fn() } } },
  supabasePublic: { auth: { signUp: vi.fn(), signInWithPassword: vi.fn(), resetPasswordForEmail: vi.fn() } },
  findSupabaseAuthUserByEmail: vi.fn(async () => null),
  listAllSupabaseAuthUsers: vi.fn(async () => [])
}));

vi.mock('../db', () => ({
  prisma: {
    users: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    buyers: { findFirst: vi.fn() },
    tokens: { create: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    $transaction: vi.fn(async (ops) => {
      if (typeof ops === 'function') {
        return await ops(prisma);
      }
      const results = [];
      for (const op of ops) {
        results.push(await op);
      }
      return results;
    })
  }
}));

vi.mock('bcryptjs', () => ({
  default: {
    hash: vi.fn(async (data: string) => `hashed_${data}`),
    compare: vi.fn(async (data: string, encrypted: string) => `hashed_${data}` === encrypted)
  }
}));

describe('Authentication Property Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts email confirmation and saves the requested workspace name', async () => {
    vi.mocked(prisma.users.findUnique).mockResolvedValue(null);
    vi.mocked(supabasePublic.auth.signUp).mockResolvedValue({ data: { user: null, session: null }, error: null });
    const redirectTo = 'https://standvault.example/admin/login';

    await AuthService.signup('new@example.com', 'Example-password', 'New Development', redirectTo);

    expect(supabasePublic.auth.signUp).toHaveBeenCalledWith({
      email: 'new@example.com',
      password: 'Example-password',
      options: { emailRedirectTo: redirectTo, data: { standvault_signup_organization: 'New Development' } }
    });
    expect(prisma.users.create).not.toHaveBeenCalled();
  });

  it('reports an existing account from either StandVault or Supabase Auth', async () => {
    const email = 'existing@example.com';
    const redirectTo = 'https://standvault.example/admin/login';
    vi.mocked(prisma.users.findUnique).mockResolvedValueOnce({ id: 'existing-account' } as any);
    await expect(AuthService.signup(email, 'Example-password', 'Development', redirectTo)).rejects.toMatchObject({ status: 409 });
    expect(supabasePublic.auth.signUp).not.toHaveBeenCalled();

    vi.mocked(prisma.users.findUnique).mockResolvedValueOnce(null);
    vi.mocked(supabasePublic.auth.signUp).mockResolvedValue({
      data: { user: null, session: null }, error: { code: 'user_already_exists' }
    } as any);
    await expect(AuthService.signup(email, 'Example-password', 'Development', redirectTo)).rejects.toMatchObject({ status: 409 });
    expect(prisma.users.create).not.toHaveBeenCalled();
  });

  it('creates a project-scoped account on the first confirmed sign-in', async () => {
    vi.mocked(prisma.users.findUnique).mockResolvedValue(null);
    const user = {
      id: 'new-auth-user', email: 'new@example.com', email_confirmed_at: '2026-01-01',
      user_metadata: { standvault_signup_organization: 'New Development', role: 'SYSTEM_ADMIN' }
    };
    vi.mocked(supabasePublic.auth.signInWithPassword).mockResolvedValue({
      data: { user, session: { access_token: 'access', refresh_token: 'refresh' } }, error: null
    } as any);
    vi.mocked(prisma.users.create).mockResolvedValue({ ...user, role: 'PROJECT_ADMIN' } as any);

    const result = await AuthService.login(user.email, 'Example-password');

    expect(result.user.role).toBe('PROJECT_ADMIN');
    expect(prisma.users.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        role: 'PROJECT_ADMIN',
        admin_assignments: { create: { project: { create: expect.objectContaining({ name: 'New Development' }) } } }
      })
    });
  });

  it('does not provision a workspace before email confirmation', async () => {
    vi.mocked(prisma.users.findUnique).mockResolvedValue(null);
    vi.mocked(supabasePublic.auth.signInWithPassword).mockResolvedValue({
      data: { user: null, session: null }, error: { code: 'email_not_confirmed' }
    } as any);

    await expect(AuthService.login('new@example.com', 'Example-password')).rejects.toMatchObject({ status: 403 });
    expect(prisma.users.create).not.toHaveBeenCalled();
  });

  it('lets a verified Auth-only account finish workspace setup after signing in', async () => {
    vi.mocked(prisma.users.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.users.findFirst).mockResolvedValue(null);
    const user = { id: 'auth-only-user', email: 'existing@example.com', email_confirmed_at: '2026-01-01', user_metadata: {} };
    vi.mocked(supabasePublic.auth.signInWithPassword).mockResolvedValue({
      data: { user, session: { access_token: 'access', refresh_token: 'refresh' } }, error: null
    } as any);
    vi.mocked(prisma.users.create).mockResolvedValue({ ...user, role: 'PROJECT_ADMIN' } as any);

    await expect(AuthService.login(user.email, 'Recovered-password')).rejects.toMatchObject({
      status: 409, code: 'WORKSPACE_SETUP_REQUIRED'
    });
    expect(prisma.users.create).not.toHaveBeenCalled();

    const result = await AuthService.login(user.email, 'Recovered-password', 'New Development');
    expect(result.user.role).toBe('PROJECT_ADMIN');
    expect(prisma.users.create).toHaveBeenCalledOnce();
    expect(prisma.users.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id: user.id,
        admin_assignments: { create: { project: { create: expect.objectContaining({ name: 'New Development' }) } } }
      })
    });
  });

  it('keeps buyer sign-in separate from admin sign-in and workspace setup', async () => {
    const email = 'test@example.com';
    vi.mocked(supabasePublic.auth.signInWithPassword).mockResolvedValue({
      data: { user: { email, user_metadata: {} }, session: { access_token: 'access' } }, error: null
    } as any);
    vi.mocked(prisma.users.findUnique)
      .mockResolvedValueOnce({ id: 'buyer', email, role: 'BUYER' } as any)
      .mockResolvedValueOnce({ id: 'admin', email, role: 'PROJECT_ADMIN' } as any)
      .mockResolvedValueOnce(null);

    await expect(AuthService.login(email, 'Example-password', undefined, 'admin'))
      .rejects.toMatchObject({ status: 403, message: expect.stringContaining('Buyer Portal') });
    await expect(AuthService.login(email, 'Example-password', undefined, 'buyer'))
      .rejects.toMatchObject({ status: 403, message: expect.stringContaining('Admin sign-in') });
    await expect(AuthService.login(email, 'Example-password', 'Unexpected Workspace', 'buyer'))
      .rejects.toMatchObject({ status: 403, message: expect.stringContaining('no buyer profile') });
    expect(prisma.users.create).not.toHaveBeenCalled();
  });

  it('directs password recovery to the app for the account role', async () => {
    const email = 'test@example.com';
    vi.mocked(prisma.users.findUnique)
      .mockResolvedValueOnce({ id: 'buyer', email, role: 'BUYER' } as any)
      .mockResolvedValueOnce({ id: 'admin', email, role: 'PROJECT_ADMIN' } as any);

    await expect(AuthService.forgotPassword(email, undefined, 'admin')).rejects.toMatchObject({ status: 403 });
    await expect(AuthService.forgotPassword(email, undefined, 'buyer')).rejects.toMatchObject({ status: 403 });
    expect(supabasePublic.auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it('preserves a legacy password when requesting a reset', async () => {
    vi.mocked(prisma.users.findUnique).mockResolvedValue({ password_hash: 'legacy-hash' } as any);
    vi.mocked(supabaseAdmin.auth.admin.createUser).mockResolvedValue({ error: null } as any);
    vi.mocked(supabasePublic.auth.resetPasswordForEmail).mockResolvedValue({ error: null } as any);

    const redirectTo = 'https://standvault.example/portal/reset-password';
    await AuthService.forgotPassword('  BUYER@example.com  ', redirectTo);

    expect(supabaseAdmin.auth.admin.createUser).toHaveBeenCalledWith({
      email: 'buyer@example.com',
      email_confirm: true,
      password_hash: 'legacy-hash'
    });
    expect(supabasePublic.auth.resetPasswordForEmail).toHaveBeenCalledWith('buyer@example.com', { redirectTo });
  });

  it('sends a reset link when the Auth account already exists', async () => {
    vi.mocked(prisma.users.findUnique).mockResolvedValue({ password_hash: null } as any);
    vi.mocked(supabaseAdmin.auth.admin.createUser).mockResolvedValue({ error: { code: 'email_exists' } } as any);
    vi.mocked(supabasePublic.auth.resetPasswordForEmail).mockResolvedValue({ error: null } as any);

    await AuthService.forgotPassword('buyer@example.com', 'https://standvault.example/admin/reset-password');

    expect(supabasePublic.auth.resetPasswordForEmail).toHaveBeenCalledOnce();
  });

  it('requests recovery for users who have an Auth account but no workspace yet', async () => {
    vi.mocked(prisma.users.findUnique).mockResolvedValue(null);
    vi.mocked(supabaseAdmin.auth.admin.listUsers)
      .mockResolvedValueOnce({ data: { users: Array.from({ length: 100 }, () => ({ email: 'other@example.com' })) }, error: null } as any)
      .mockResolvedValueOnce({ data: { users: [{ email: 'new@example.com' }] }, error: null } as any);
    vi.mocked(supabasePublic.auth.resetPasswordForEmail).mockResolvedValue({ data: {}, error: null });

    const redirectTo = 'https://standvault.example/admin/reset-password';
    await expect(AuthService.forgotPassword('new@example.com', redirectTo)).resolves.toBeUndefined();

    expect(supabaseAdmin.auth.admin.createUser).not.toHaveBeenCalled();
    expect(supabaseAdmin.auth.admin.listUsers).toHaveBeenLastCalledWith({ page: 2, perPage: 100 });
    expect(supabasePublic.auth.resetPasswordForEmail).toHaveBeenCalledWith('new@example.com', { redirectTo });
  });

  it('reports a missing account before requesting a recovery email', async () => {
    vi.mocked(prisma.users.findUnique).mockResolvedValue(null);
    vi.mocked(supabaseAdmin.auth.admin.listUsers).mockResolvedValue({ data: { users: [] }, error: null } as any);

    await expect(AuthService.forgotPassword('missing@example.com')).rejects.toMatchObject({ status: 404 });
    expect(supabasePublic.auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it('Property 1: Valid credentials authenticate; invalid credentials are rejected', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 8 }),
        fc.string({ minLength: 8 }),
        fc.boolean(),
        async (password, guess, same) => {
          const actualGuess = same ? password : guess;
          const isSame = password === actualGuess;
          
          const hash = `hashed_${password}`;
          const user = {
            id: 'mock-id',
            email: 'test@example.com',
            password_hash: hash,
            role: 'BUYER'
          };

          vi.mocked(prisma.users.findUnique).mockResolvedValue(user as any);
          vi.mocked(supabasePublic.auth.signInWithPassword).mockResolvedValue(
            isSame
              ? { data: { session: { access_token: 'access-token' }, user: {} }, error: null } as any
              : { data: { session: null, user: null }, error: new Error('Invalid credentials') } as any
          );

          if (isSame) {
            const result = await AuthService.login('test@example.com', actualGuess);
            expect(result.token).toBe('access-token');
            expect(result.user.id).toBe(user.id);
          } else {
            if (password !== actualGuess) {
              await expect(AuthService.login('test@example.com', actualGuess)).rejects.toMatchObject({
                status: 401
              });
            }
          }
        }
      ),
      { numRuns: 100 }
    );
  }, 10000);

  it('Property 2: Password reset link is single-use', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 10 }),
        fc.string({ minLength: 8 }),
        async (token, newPassword) => {
          const tokenHash = `hashed_${token}`;
          
          const mockTokens = [{
            id: 'token-1',
            user_id: 'user-1',
            token_hash: tokenHash,
            type: 'PASSWORD_RESET',
            expires_at: new Date(Date.now() + 100000),
            used_at: null
          }];

          vi.mocked(prisma.tokens.findMany).mockResolvedValue(mockTokens as any);
          vi.mocked(prisma.tokens.updateMany).mockResolvedValue({ count: 1 } as any);
          vi.mocked(prisma.users.update).mockResolvedValue({ id: 'user-1', email: 'u1@example.com' } as any);
          vi.mocked(supabaseAdmin.auth.admin.createUser).mockResolvedValue({ error: null } as any);

          // First use should succeed
          await AuthService.resetPassword(token, newPassword);
          expect(prisma.$transaction).toHaveBeenCalled();

          // After first use
          vi.mocked(prisma.tokens.findMany).mockResolvedValue([] as any);

          // Second use should fail
          await expect(AuthService.resetPassword(token, newPassword)).rejects.toMatchObject({
            status: 400
          });
        }
      ),
      { numRuns: 100 }
    );
  }, 10000);

  it('Property 3: Invitation token is single-use', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 10 }),
        fc.string({ minLength: 8 }),
        async (token, newPassword) => {
          const tokenHash = `hashed_${token}`;
          
          const mockTokens = [{
            id: 'token-inv-1',
            user_id: 'user-2',
            token_hash: tokenHash,
            type: 'INVITATION',
            expires_at: new Date(Date.now() + 100000),
            used_at: null
          }];

          vi.mocked(prisma.tokens.findMany).mockResolvedValue(mockTokens as any);
          vi.mocked(prisma.tokens.updateMany).mockResolvedValue({ count: 1 } as any);
          vi.mocked(prisma.users.update).mockResolvedValue({ id: 'user-2', email: 'u2@example.com' } as any);
          vi.mocked(supabaseAdmin.auth.admin.createUser).mockResolvedValue({ error: null } as any);

          // First use should succeed
          await AuthService.setPassword(token, newPassword);
          expect(prisma.$transaction).toHaveBeenCalled();

          // After first use
          vi.mocked(prisma.tokens.findMany).mockResolvedValue([] as any);

          // Second use should fail
          await expect(AuthService.setPassword(token, newPassword)).rejects.toMatchObject({
            status: 400
          });
        }
      ),
      { numRuns: 100 }
    );
  }, 10000);
});
