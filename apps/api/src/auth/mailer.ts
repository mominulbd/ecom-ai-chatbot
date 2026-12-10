/**
 * Pluggable transactional mailer.
 *
 *   EMAIL_TRANSPORT=log   (default) logs the email (recipient masked, links included) — dev/test.
 *   EMAIL_TRANSPORT=smtp  sends through SMTP_URL (e.g. smtps://user:pass@smtp.example.com:465) with nodemailer.
 *
 * Injected anywhere with `@Inject(MAILER) private readonly mailer: Mailer` (provided globally by AuthModule).
 */
import type { ApiEnv, Logger } from "@ecom/shared";
import { maskPii } from "@ecom/shared";

export const MAILER = Symbol("MAILER");

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Optional reply-to address (e.g. the inviter). */
  replyTo?: string;
  /** Tag for logs/metrics, e.g. "invitation", "password_reset". */
  tag: string;
}

export interface Mailer {
  readonly transport: "log" | "smtp";
  send(message: MailMessage): Promise<void>;
}

/** Logs emails instead of sending them. Never used when EMAIL_TRANSPORT=smtp. */
export class LogMailer implements Mailer {
  readonly transport = "log" as const;
  constructor(
    private readonly log: Logger,
    private readonly from: string,
  ) {}

  async send(message: MailMessage): Promise<void> {
    const links = [...message.text.matchAll(/https?:\/\/\S+/g)].map((m) => m[0]);
    this.log.info({ to: maskPii(message.to), from: this.from, subject: message.subject, tag: message.tag, links }, "email (log transport)");
  }
}

/** Minimal structural type of the nodemailer API we use (keeps the dependency optional at type level). */
interface NodemailerTransport {
  sendMail(opts: { from: string; to: string; subject: string; html: string; text: string; replyTo?: string }): Promise<{ messageId?: string }>;
  verify?(): Promise<unknown>;
}
interface NodemailerModule {
  createTransport(url: string): NodemailerTransport;
}

export class SmtpMailer implements Mailer {
  readonly transport = "smtp" as const;
  private transporter: Promise<NodemailerTransport> | undefined;

  constructor(
    private readonly log: Logger,
    private readonly from: string,
    private readonly url: string,
  ) {}

  private getTransport(): Promise<NodemailerTransport> {
    this.transporter ??= (async () => {
      // Indirect specifier: nodemailer is a runtime dependency of @ecom/api (see package.json).
      const specifier = "nodemailer";
      const mod = (await import(specifier)) as { default?: NodemailerModule } & Partial<NodemailerModule>;
      const nm = (mod.default ?? mod) as NodemailerModule;
      return nm.createTransport(this.url);
    })();
    return this.transporter;
  }

  async send(message: MailMessage): Promise<void> {
    const transport = await this.getTransport();
    try {
      const info = await transport.sendMail({
        from: this.from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(message.replyTo ? { replyTo: message.replyTo } : {}),
      });
      this.log.info({ to: maskPii(message.to), tag: message.tag, messageId: info.messageId }, "email sent");
    } catch (err) {
      this.log.error({ err, to: maskPii(message.to), tag: message.tag }, "email send failed");
      throw err;
    }
  }
}

export function createMailer(env: Pick<ApiEnv, "EMAIL_TRANSPORT" | "SMTP_URL" | "EMAIL_FROM" | "NODE_ENV">, log: Logger): Mailer {
  if (env.EMAIL_TRANSPORT === "smtp") {
    if (!env.SMTP_URL) throw new Error("EMAIL_TRANSPORT=smtp requires SMTP_URL");
    return new SmtpMailer(log, env.EMAIL_FROM, env.SMTP_URL);
  }
  if (env.NODE_ENV === "production") log.warn("EMAIL_TRANSPORT=log in production: emails are only logged, not delivered");
  return new LogMailer(log, env.EMAIL_FROM);
}
