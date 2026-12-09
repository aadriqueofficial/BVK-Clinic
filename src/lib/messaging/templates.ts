/**
 * Template text helpers, with no I/O — safe in the browser, where the
 * template editor previews a message as it is typed. Kept apart from
 * ./index.ts, which reaches the gateways and their mail library.
 */

const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

/** Placeholders a template body still expects. */
export function placeholdersIn(body: string): string[] {
  return [...new Set([...body.matchAll(PLACEHOLDER)].map((m) => m[1]))];
}

/**
 * Fills `{{name}}` placeholders.
 *
 * A value that is missing is left as its placeholder rather than replaced with
 * an empty string, so an unfinished message is obvious in the preview instead
 * of reaching a patient with a hole in it.
 */
export function renderTemplate(
  body: string,
  variables: Record<string, string | null | undefined>,
): string {
  return body.replace(PLACEHOLDER, (match, name: string) => {
    const value = variables[name];
    return value == null || value === "" ? match : value;
  });
}
