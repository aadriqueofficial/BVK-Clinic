import "server-only";
import nodemailer from "nodemailer";
import type { MessageChannel } from "@/generated/prisma/enums";
import type { DeliveryReceipt, MessagingProvider, OutboundMessage } from "./index";

/**
 * Email from the clinic's own Gmail account, for a clinic without a domain of
 * its own to send from (Resend needs one).
 *
 * Gmail sends over SMTP, not HTTP, so unlike the gateways in ./gateways.ts
 * this uses a mail library. It signs in with a Google *app password* — a
 * 16-character password Google issues for one app once 2-Step Verification
 * is on — never the account's real password. Google caps a personal account
 * at roughly 500 messages a day, far above a small clinic's email volume.
 *
 * Gmail gives no delivery receipts: a message stops at SENT.
 */

const TIMEOUT_MS = 15_000;

/** The slice of a nodemailer transport this file uses; a fake in tests. */
export interface MailTransport {
  sendMail(mail: {
    from: string;
    to: string;
    subject: string;
    text: string;
    replyTo?: string;
  }): Promise<{ messageId?: string }>;
  verify(): Promise<unknown>;
}

export function gmailTransport(user: string, appPassword: string): MailTransport {
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    // Google shows app passwords in groups of four; the spaces are not part of it.
    auth: { user, pass: appPassword.replace(/\s+/g, "") },
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
}

/** Signs in to Gmail without sending anything: proves the app password works. */
export async function verifyGmail(
  transport: MailTransport,
): Promise<{ healthy: boolean; detail: string }> {
  try {
    await transport.verify();
    return { healthy: true, detail: "Gmail accepted the app password." };
  } catch (error) {
    return { healthy: false, detail: gmailFailure(error) };
  }
}

/** Why Gmail refused, without ever echoing the credential. */
function gmailFailure(error: unknown): string {
  const code = (error as { code?: unknown; responseCode?: unknown } | null) ?? {};
  if (code.code === "EAUTH" || code.responseCode === 535) {
    return "Gmail rejected the sign-in. Check the address and create a new app password (2-Step Verification must be on).";
  }
  if (code.code === "ETIMEDOUT" || code.code === "ECONNECTION" || code.code === "ESOCKET") {
    return "Gmail could not be reached.";
  }
  if (code.responseCode === 550 || code.responseCode === 554) {
    return "Gmail refused the message, possibly the daily sending limit.";
  }
  return "Gmail did not accept the message.";
}

export class GmailProvider implements MessagingProvider {
  readonly name = "gmail";
  readonly channel: MessageChannel = "EMAIL";

  constructor(
    private readonly user: string,
    private readonly transport: MailTransport,
    /** Shown as the sender's name, e.g. "BVK Dental, Suryapet". */
    private readonly fromName?: string,
    private readonly replyTo?: string,
  ) {}

  async send(message: OutboundMessage): Promise<DeliveryReceipt> {
    const name = this.fromName?.replace(/["\\]/g, "");
    try {
      const info = await this.transport.sendMail({
        from: name ? `"${name}" <${this.user}>` : this.user,
        to: message.to,
        subject: message.subject ?? "A message from your clinic",
        text: message.body,
        ...(this.replyTo ? { replyTo: this.replyTo } : {}),
      });
      return { providerName: this.name, providerRef: info.messageId ?? null, status: "SENT" };
    } catch (error) {
      return {
        providerName: this.name,
        providerRef: null,
        status: "FAILED",
        failureReason: gmailFailure(error),
      };
    }
  }
}
