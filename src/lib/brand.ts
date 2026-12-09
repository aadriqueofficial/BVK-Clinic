/**
 * White-label brand. Every name a person sees — the wordmark, page titles,
 * emails, the authenticator entry — comes from here, so rebranding for
 * another clinic is a change to this file (and `Logo` in
 * `src/components/shell/logo.tsx` if the mark changes too).
 *
 * Internal identifiers (cookie names, storage keys, the npm package name) are
 * deliberately not branded: renaming them would sign people out for nothing.
 */
export const BRAND = {
  /** The product as the clinic's staff know it: titles, emails, 2FA issuer. */
  productName: "BVK Dental",
  /** First line of the wordmark. */
  wordmark: "BVK",
  /** Second line of the wordmark, set in the italic serif. */
  wordmarkSub: "Dental & Implant Centre",
  /** The clinic's full legal name, for footers and printed documents. */
  legalName: "BVK Superspeciality Dental, Maxillofacial Trauma Care & Implant Centre",
  /** Sign-in page headline and the site description. */
  headline: "Your clinic.",
  headlineEmphasis: "One calm workspace.",
  description:
    "Appointments, chair-side queues, patient records and patient communication for BVK Superspeciality Dental, Suryapet.",
  /**
   * Who to ask about the plan (add-ons) or a messaging channel. Whoever
   * supports this deployment — a sentence fragment that follows "Contact".
   */
  support: "your system administrator",
  /**
   * Staff who sign in with a username instead of an email are stored as
   * `<username>@<usernameDomain>`. `.invalid` is reserved (RFC 2606): no
   * mail can ever be delivered there, so a reset link is never sent to an
   * address someone else could own.
   */
  usernameDomain: "bvk.invalid",
} as const;
