import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { CLIENT_IP_HEADER } from '../../common/auth-request.js';
import type { AuditService } from '../audit/audit.service.js';

/** Routes on which a new session means somebody has just signed in. */
const SIGN_IN_PATHS = new Set(['/sign-in/email', '/two-factor/verify-totp', '/two-factor/verify-backup-code', '/callback/:id', '/verify-email']);
/** Routes on which a 401 means a wrong password or code. */
const SECRET_PATHS = new Set(['/sign-in/email', '/two-factor/verify-totp', '/two-factor/verify-backup-code']);

export function clientOf(headers: Headers | undefined): { ip: string | null; userAgent: string | null } {
  return { ip: headers?.get(CLIENT_IP_HEADER) || null, userAgent: headers?.get('user-agent') ?? null };
}

/** Writes sign-ins, failed sign-ins and password changes to the audit log. */
export function auditPlugin(audit: AuditService) {
  return {
    id: 'filesvault-audit',
    hooks: {
      after: [
        {
          matcher: () => true,
          handler: createAuthMiddleware(async (ctx) => {
            if (!ctx.request) return;
            const client = clientOf(ctx.request.headers);
            const returned: unknown = ctx.context.returned;

            if (returned instanceof APIError) {
              if (returned.statusCode !== 401 || !SECRET_PATHS.has(ctx.path)) return;
              const email = (ctx.body as { email?: unknown } | undefined)?.email;
              const known = typeof email === 'string' ? await ctx.context.internalAdapter.findUserByEmail(email.trim().toLowerCase()) : null;
              await audit.record({ action: 'failed_login', userId: known?.user.id, ...client });
              return;
            }

            if (ctx.path === '/change-password') {
              await audit.record({ action: 'password_change', userId: ctx.context.session?.user.id, ...client });
              return;
            }

            // Somebody already signed in who confirms a code is switching 2FA on, not signing in.
            const signedIn = ctx.context.newSession;
            if (signedIn && !ctx.context.session && SIGN_IN_PATHS.has(ctx.path)) {
              await audit.record({ action: 'login', userId: signedIn.user.id, ...client });
            }
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
