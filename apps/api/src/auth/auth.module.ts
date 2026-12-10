import { Global, Module } from "@nestjs/common";
import { getApiEnv, getAppLogger } from "../config/config.module.js";
import { getDb } from "../db/db.module.js";
import { createAuth, type Auth } from "./auth.js";
import { createMailer, MAILER, type Mailer } from "./mailer.js";
import { MeController } from "./me.controller.js";

/** Injection token for the Better Auth instance: constructor(@Inject(AUTH) private readonly auth: Auth) {} */
export const AUTH = Symbol("AUTH");
export { MAILER };

let sharedMailer: Mailer | undefined;
/** Transactional mailer (EMAIL_TRANSPORT=log|smtp). Inject with @Inject(MAILER). */
export function getMailer(): Mailer {
  sharedMailer ??= createMailer(getApiEnv(), getAppLogger().child({ component: "mailer" }));
  return sharedMailer;
}

let sharedAuth: Auth | undefined;
export function getAuth(): Auth {
  sharedAuth ??= createAuth({ db: getDb(), env: getApiEnv(), log: getAppLogger(), mailer: getMailer() });
  return sharedAuth;
}

@Global()
@Module({
  controllers: [MeController],
  providers: [
    { provide: AUTH, useFactory: getAuth },
    { provide: MAILER, useFactory: getMailer },
  ],
  exports: [AUTH, MAILER],
})
export class AuthModule {}
