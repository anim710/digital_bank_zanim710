import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { getDb } from "./server/db";
import { log } from "./server/log";

const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCK_MINUTES = 15;
// Compared against when the email is unknown so response time doesn't reveal which emails exist.
const DUMMY_HASH = "$2b$12$mMte7vxgAAUlI8sdtSk2xe3OHPOgwLdceaqj3Z3TM5fsH8j2HhvWO";

class LockedError extends CredentialsSignin {
  code = "locked";
}
class InactiveError extends CredentialsSignin {
  code = "inactive";
}

const credentialsSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: { type: "email" }, password: { type: "password" } },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase();
        const db = getDb();
        const user = await db.user.findUnique({
          where: { email },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            status: true,
            passwordHash: true,
            failedLoginAttempts: true,
            loginLockedUntil: true,
          },
        });
        if (!user) {
          await bcrypt.compare(parsed.data.password, DUMMY_HASH);
          return null;
        }
        if (user.loginLockedUntil && user.loginLockedUntil > new Date()) throw new LockedError();

        if (!(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
          const attempts = user.failedLoginAttempts + 1;
          const lock = attempts >= MAX_LOGIN_ATTEMPTS;
          await db.user.update({
            where: { id: user.id },
            data: {
              failedLoginAttempts: lock ? 0 : attempts,
              loginLockedUntil: lock ? new Date(Date.now() + LOGIN_LOCK_MINUTES * 60_000) : null,
            },
          });
          log.warn("login_failed", { userId: user.id, locked: lock });
          if (lock) throw new LockedError();
          return null;
        }
        if (user.status !== "ACTIVE") throw new InactiveError();
        if (user.failedLoginAttempts > 0 || user.loginLockedUntil) {
          await db.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, loginLockedUntil: null } });
        }
        log.info("login_succeeded", { userId: user.id, role: user.role });
        return { id: user.id, name: user.name, email: user.email, role: user.role };
      },
    }),
  ],
});
