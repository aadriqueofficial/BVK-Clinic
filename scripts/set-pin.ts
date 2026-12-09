import "dotenv/config";
import { hashPassword } from "@/lib/auth/password";
import { loginEmail, loginLabel } from "@/lib/auth/login-id";
import { prisma } from "@/lib/db";

/**
 * Sets a staff member's sign-in PIN or password from the command line — the
 * recovery for a username account, which has no mailbox to reset through.
 *
 *   npm run user:set-pin -- <username|email> <pin>
 *
 * Signs the person out on every other device (sessionVersion) and records
 * the change in each of their organizations' audit logs. Two-factor is left
 * as it is. Nothing here is stored or printed except the account's label.
 */

const TX_OPTIONS = { timeout: 20_000, maxWait: 10_000 } as const;

async function main() {
  const [identifier, pin] = process.argv.slice(2);
  if (!identifier || !pin) {
    console.error("Usage: npm run user:set-pin -- <username|email> <pin>");
    process.exit(1);
  }
  if (pin.length < 6) {
    console.error("Use at least six characters.");
    process.exit(1);
  }

  const email = loginEmail(identifier);
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, memberships: { select: { organizationId: true } } },
  });
  if (!user) {
    console.error(`No account signs in as "${loginLabel(email)}".`);
    process.exit(1);
  }

  const passwordHash = await hashPassword(pin);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        mustChangePassword: false,
        passwordChangedAt: new Date(),
        sessionVersion: { increment: 1 },
      },
    });
    await tx.auditLog.createMany({
      data: user.memberships.map((m) => ({
        organizationId: m.organizationId,
        userId: null,
        action: "RECORD_UPDATED" as const,
        entityType: "User",
        entityId: user.id,
        summary: `Set a new sign-in PIN for ${user.name} (command line)`,
      })),
    });
  }, TX_OPTIONS);

  console.log(`New PIN set for ${user.name} (${loginLabel(email)}). Other sessions are signed out.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
