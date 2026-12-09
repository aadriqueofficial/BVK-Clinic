import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GmailProvider, verifyGmail, type MailTransport } from "@/lib/messaging/gmail";

/** Email from the clinic's Gmail, against a fake mail transport. */

function fakeTransport(fail?: { code?: string; responseCode?: number }) {
  const sent: Parameters<MailTransport["sendMail"]>[0][] = [];
  const transport: MailTransport = {
    async sendMail(mail) {
      if (fail) throw Object.assign(new Error("smtp said no, pass=secret"), fail);
      sent.push(mail);
      return { messageId: "<m1@gmail.com>" };
    },
    async verify() {
      if (fail) throw Object.assign(new Error("auth failed"), fail);
      return true;
    },
  };
  return { transport, sent };
}

const message = {
  channel: "EMAIL" as const,
  to: "asha@example.in",
  subject: "Your report",
  body: "Your report is attached.",
};

describe("Gmail", () => {
  it("sends as the clinic, by name, with replies to its inbox", async () => {
    const { transport, sent } = fakeTransport();
    const receipt = await new GmailProvider("clinic@gmail.com", transport, 'BVK "Dental"', "clinic@gmail.com").send(message);
    assert.deepEqual(receipt, { providerName: "gmail", providerRef: "<m1@gmail.com>", status: "SENT" });
    assert.deepEqual(sent[0], {
      from: '"BVK Dental" <clinic@gmail.com>',
      to: "asha@example.in",
      subject: "Your report",
      text: "Your report is attached.",
      replyTo: "clinic@gmail.com",
    });
  });

  it("reports a refused sign-in plainly, never the server's own words", async () => {
    const { transport } = fakeTransport({ code: "EAUTH", responseCode: 535 });
    const receipt = await new GmailProvider("clinic@gmail.com", transport).send(message);
    assert.equal(receipt.status, "FAILED");
    assert.match(receipt.failureReason!, /app password/);
    assert.doesNotMatch(receipt.failureReason!, /secret/);
  });

  it("checks the app password without sending", async () => {
    assert.deepEqual(await verifyGmail(fakeTransport().transport), {
      healthy: true,
      detail: "Gmail accepted the app password.",
    });
    const refused = await verifyGmail(fakeTransport({ code: "EAUTH" }).transport);
    assert.equal(refused.healthy, false);
  });
});
