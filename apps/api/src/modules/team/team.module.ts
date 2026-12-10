import { Module } from "@nestjs/common";
import { InvitationsController, MembersController } from "./team.controller.js";
import { TeamService } from "./team.service.js";

/** Team: members (roles, removal, availability) and email invitations (create, resend, revoke, preview, accept). */
@Module({
  controllers: [MembersController, InvitationsController],
  providers: [TeamService],
  exports: [TeamService],
})
export class TeamModule {}
