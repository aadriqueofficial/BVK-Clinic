import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { BRAND } from "@/lib/brand";
import { isUsernameAccount, loginEmail, loginLabel } from "../login-id";

describe("login identifiers", () => {
  const domain = BRAND.usernameDomain;

  it("maps a username to its reserved-domain address", () => {
    assert.equal(loginEmail("  Vamshi "), `vamshi@${domain}`);
    assert.equal(loginEmail("dr.vijaya-2"), `dr.vijaya-2@${domain}`);
  });

  it("leaves an email as it is, lowercased", () => {
    assert.equal(loginEmail("Dr@Example.test"), "dr@example.test");
  });

  it("passes anything else through to fail validation", () => {
    assert.equal(loginEmail("a"), "a");
    assert.equal(loginEmail("has space"), "has space");
  });

  it("shows a username account by its username", () => {
    assert.ok(isUsernameAccount(`admin@${domain}`));
    assert.equal(loginLabel(`admin@${domain}`), "admin");
    assert.equal(loginLabel("dr@example.test"), "dr@example.test");
  });
});
