import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_PIPE } from "@nestjs/core";
import { ConfigModule, getAppLogger } from "./config/config.module.js";
import { DbModule } from "./db/db.module.js";
import { RedisModule } from "./redis/redis.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { TenancyModule } from "./tenancy/tenancy.module.js";
import { QueueModule } from "./queue/queue.module.js";
import { RealtimeModule } from "./realtime/realtime.module.js";
import { HealthModule } from "./health/health.module.js";
import { AuthGuard } from "./common/guards/auth.guard.js";
import { PlatformAdminGuard } from "./common/guards/platform-admin.guard.js";
import { TenantGuard } from "./common/guards/tenant.guard.js";
import { ZodValidationPipe } from "./common/zod.js";
import { AllExceptionsFilter } from "./common/exception.filter.js";
// Feature modules — one folder each under src/modules, owned by feature agents.
import { WorkspacesModule } from "./modules/workspaces/workspaces.module.js";
import { TeamModule } from "./modules/team/team.module.js";
import { AuditModule } from "./modules/audit/audit.module.js";
import { ChannelsModule } from "./modules/channels/channels.module.js";
import { MetaCallbacksModule } from "./modules/meta-callbacks/meta-callbacks.module.js";
import { InboxModule } from "./modules/inbox/inbox.module.js";
import { ContactsModule } from "./modules/contacts/contacts.module.js";
import { CommentsModule } from "./modules/comments/comments.module.js";
import { CatalogModule } from "./modules/catalog/catalog.module.js";
import { OrdersModule } from "./modules/orders/orders.module.js";
import { DeliveryModule } from "./modules/delivery/delivery.module.js";
import { KnowledgeModule } from "./modules/knowledge/knowledge.module.js";
import { AiSettingsModule } from "./modules/ai-settings/ai-settings.module.js";
import { TestLabModule } from "./modules/test-lab/test-lab.module.js";
import { PlaybooksModule } from "./modules/playbooks/playbooks.module.js";
import { HomeModule } from "./modules/home/home.module.js";
import { TutorialsModule } from "./modules/tutorials/tutorials.module.js";
import { AdminModule } from "./modules/admin/admin.module.js";
import { UsageModule } from "./modules/usage/usage.module.js";
import { WhatsAppTemplatesModule } from "./modules/whatsapp-templates/whatsapp-templates.module.js";

@Module({
  imports: [
    // core (global)
    ConfigModule,
    DbModule,
    RedisModule,
    AuthModule,
    TenancyModule,
    QueueModule,
    RealtimeModule,
    HealthModule,
    // features
    WorkspacesModule,
    TeamModule,
    AuditModule,
    ChannelsModule,
    MetaCallbacksModule,
    InboxModule,
    ContactsModule,
    CommentsModule,
    CatalogModule,
    OrdersModule,
    DeliveryModule,
    KnowledgeModule,
    AiSettingsModule,
    TestLabModule,
    PlaybooksModule,
    HomeModule,
    TutorialsModule,
    AdminModule,
    UsageModule,
    WhatsAppTemplatesModule,
  ],
  providers: [
    // Guard order matters: authenticate -> platform admin -> workspace/roles.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PlatformAdminGuard },
    { provide: APP_GUARD, useClass: TenantGuard },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_FILTER, useFactory: () => new AllExceptionsFilter(getAppLogger()) },
  ],
})
export class AppModule {}
