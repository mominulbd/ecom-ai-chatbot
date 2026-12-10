import { describe, expect, it } from "vitest";
import { invitationEmail } from "./emails.js";

describe("invitationEmail", () => {
  it("escapes workspace and inviter names and includes the link", () => {
    const m = invitationEmail({
      to: "a@example.com",
      workspaceName: "<script>x</script> Shop",
      inviterName: "Rahim & Co",
      role: "agent",
      url: "https://app.example.com/invite/0193",
      locale: "bn",
      expiresInDays: 7,
    });
    expect(m.html).not.toContain("<script>x</script>");
    expect(m.html).toContain("&lt;script&gt;");
    expect(m.html).toContain("Rahim &amp; Co");
    expect(m.text).toContain("https://app.example.com/invite/0193");
    expect(m.html).toContain("৭ দিন");
  });
});
