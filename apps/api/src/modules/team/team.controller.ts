import { Controller, Delete, Get, HttpCode, Patch, Post, Put } from "@nestjs/common";
import {
  CreateInvitationBody,
  IdParams,
  MemberParams,
  UpdateAvailabilityBody,
  UpdateMemberBody,
  type AcceptInvitationResponse,
  type CreateInvitationBody as CreateInvitationBodyT,
  type IdParams as IdParamsT,
  type Invitation,
  type InvitationPreview,
  type InvitationsResponse,
  type Member,
  type MembersResponse,
  type OkResponse,
  type UpdateAvailabilityBody as UpdateAvailabilityBodyT,
  type UpdateMemberBody as UpdateMemberBodyT,
} from "@ecom/contracts";
import type { z } from "zod";
import { Public, ReqCtx, Roles, UserScope } from "../../common/decorators.js";
import type { RequestContext } from "../../common/request-context.js";
import { ZBody, ZParams } from "../../common/zod.js";
import { TeamService } from "./team.service.js";

type MemberParamsT = z.infer<typeof MemberParams>;

/** /api/v1/members — team list, role changes, removal, own availability. */
@Controller("members")
export class MembersController {
  constructor(private readonly team: TeamService) {}

  @Get()
  list(): Promise<MembersResponse> {
    return this.team.listMembers();
  }

  // Declared before ":memberId" routes so "me" is never parsed as an id.
  @Put("me/availability")
  updateMyAvailability(@ZBody(UpdateAvailabilityBody) body: UpdateAvailabilityBodyT): Promise<Member> {
    return this.team.updateMyAvailability(body);
  }

  @Patch(":memberId")
  @Roles("owner", "admin")
  update(@ZParams(MemberParams) params: MemberParamsT, @ZBody(UpdateMemberBody) body: UpdateMemberBodyT): Promise<Member> {
    return this.team.updateMemberRole(params.memberId, body);
  }

  @Delete(":memberId")
  @Roles("owner", "admin")
  remove(@ZParams(MemberParams) params: MemberParamsT): Promise<OkResponse> {
    return this.team.removeMember(params.memberId);
  }
}

/** /api/v1/invitations — invite by email, resend, revoke, public preview, accept. */
@Controller("invitations")
export class InvitationsController {
  constructor(private readonly team: TeamService) {}

  @Get()
  @Roles("owner", "admin")
  list(): Promise<InvitationsResponse> {
    return this.team.listInvitations();
  }

  @Post()
  @Roles("owner", "admin")
  create(@ZBody(CreateInvitationBody) body: CreateInvitationBodyT): Promise<Invitation> {
    return this.team.createInvitation(body);
  }

  @Delete(":id")
  @Roles("owner", "admin")
  revoke(@ZParams(IdParams) params: IdParamsT): Promise<OkResponse> {
    return this.team.revokeInvitation(params.id);
  }

  @Post(":id/resend")
  @HttpCode(200)
  @Roles("owner", "admin")
  resend(@ZParams(IdParams) params: IdParamsT): Promise<Invitation> {
    return this.team.resendInvitation(params.id);
  }

  @Get(":id/preview")
  @Public()
  preview(@ZParams(IdParams) params: IdParamsT): Promise<InvitationPreview> {
    return this.team.previewInvitation(params.id);
  }

  @Post(":id/accept")
  @HttpCode(200)
  @UserScope()
  accept(@ReqCtx() ctx: RequestContext, @ZParams(IdParams) params: IdParamsT): Promise<AcceptInvitationResponse> {
    return this.team.acceptInvitation(ctx, params.id);
  }
}
