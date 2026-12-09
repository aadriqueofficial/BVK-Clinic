import { BRAND } from "@/lib/brand";

/**
 * Staff sign in with an email, or with a username where the clinic gave them
 * one. A username is stored as an address on the reserved domain in
 * `BRAND.usernameDomain`, so accounts, sessions, rate limits and audit keep
 * one identifier and nothing else has to know usernames exist.
 */

const USERNAME = /^[a-z0-9][a-z0-9._-]{1,38}[a-z0-9]$/;

/** The account address a typed identifier means, lowercased. */
export function loginEmail(identifier: string): string {
  const id = identifier.trim().toLowerCase();
  if (id.includes("@") || !USERNAME.test(id)) return id;
  return `${id}@${BRAND.usernameDomain}`;
}

/** True for an account that signs in with a username and has no mailbox. */
export function isUsernameAccount(email: string): boolean {
  return email.toLowerCase().endsWith(`@${BRAND.usernameDomain}`);
}

/** What to show for an account: its username, or its email. */
export function loginLabel(email: string): string {
  return isUsernameAccount(email) ? email.slice(0, email.lastIndexOf("@")) : email;
}
