import { Controller, Delete, Get, HttpCode, Patch, Post } from "@nestjs/common";
import {
  ChannelParams,
  ConnectFacebookPagesBody,
  ConnectInstagramBody,
  OAuthCallbackBody,
  OAuthStartBody,
  UpdateChannelBody,
  WhatsAppEmbeddedSignupBody,
  type ChannelConnection,
  type ChannelHealth,
  type ChannelsResponse,
  type ConnectFacebookPagesBody as ConnectFacebookPagesBodyT,
  type ConnectInstagramBody as ConnectInstagramBodyT,
  type ConnectResult,
  type FacebookPagesResponse,
  type OAuthCallbackBody as OAuthCallbackBodyT,
  type OAuthStartBody as OAuthStartBodyT,
  type OAuthStartResponse,
  type OkResponse,
  type UpdateChannelBody as UpdateChannelBodyT,
  type WhatsAppEmbeddedSignupBody as WhatsAppEmbeddedSignupBodyT,
} from "@ecom/contracts";
import { Roles } from "../../common/decorators.js";
import { ZBody, ZParams } from "../../common/zod.js";
import { ChannelHealthService } from "./channel-health.service.js";
import { ChannelsService } from "./channels.service.js";
import { ConnectService } from "./connect.service.js";

type ChannelParamsT = { channelId: string };

/**
 * /api/v1/channels — connected channels (endpoints map: listChannels, updateChannel, disconnectChannel,
 * channelHealth, channelResubscribe, facebookOAuth*, facebookConnectPages, instagram*, whatsappEmbeddedSignup).
 */
@Controller("channels")
export class ChannelsController {
  constructor(
    private readonly channels: ChannelsService,
    private readonly health: ChannelHealthService,
    private readonly connect: ConnectService,
  ) {}

  @Get()
  list(): Promise<ChannelsResponse> {
    return this.channels.list();
  }

  /* --------------------------------- connect --------------------------------- */

  @Post("facebook/oauth/start")
  @HttpCode(200)
  @Roles("owner", "admin")
  facebookStart(@ZBody(OAuthStartBody) body: OAuthStartBodyT): Promise<OAuthStartResponse> {
    return this.connect.facebookStart(body);
  }

  @Post("facebook/oauth/callback")
  @HttpCode(200)
  @Roles("owner", "admin")
  facebookCallback(@ZBody(OAuthCallbackBody) body: OAuthCallbackBodyT): Promise<FacebookPagesResponse> {
    return this.connect.facebookCallback(body);
  }

  @Post("facebook/pages")
  @HttpCode(200)
  @Roles("owner", "admin")
  facebookConnectPages(@ZBody(ConnectFacebookPagesBody) body: ConnectFacebookPagesBodyT): Promise<ConnectResult> {
    return this.connect.facebookConnectPages(body);
  }

  @Post("instagram/oauth/start")
  @HttpCode(200)
  @Roles("owner", "admin")
  instagramStart(@ZBody(OAuthStartBody) body: OAuthStartBodyT): Promise<OAuthStartResponse> {
    return this.connect.instagramStart(body);
  }

  @Post("instagram/oauth/callback")
  @HttpCode(200)
  @Roles("owner", "admin")
  instagramConnect(@ZBody(ConnectInstagramBody) body: ConnectInstagramBodyT): Promise<ConnectResult> {
    return this.connect.instagramConnect(body);
  }

  @Post("whatsapp/embedded-signup")
  @HttpCode(200)
  @Roles("owner", "admin")
  whatsappEmbeddedSignup(@ZBody(WhatsAppEmbeddedSignupBody) body: WhatsAppEmbeddedSignupBodyT): Promise<ConnectResult> {
    return this.connect.whatsappEmbeddedSignup(body);
  }

  /* ------------------------------ per connection ------------------------------ */

  @Patch(":channelId")
  @Roles("owner", "admin")
  update(@ZParams(ChannelParams) p: ChannelParamsT, @ZBody(UpdateChannelBody) body: UpdateChannelBodyT): Promise<ChannelConnection> {
    return this.channels.update(p.channelId, body);
  }

  @Delete(":channelId")
  @Roles("owner", "admin")
  disconnect(@ZParams(ChannelParams) p: ChannelParamsT): Promise<OkResponse> {
    return this.channels.disconnect(p.channelId);
  }

  @Get(":channelId/health")
  channelHealth(@ZParams(ChannelParams) p: ChannelParamsT): Promise<ChannelHealth> {
    return this.health.get(p.channelId);
  }

  @Post(":channelId/resubscribe")
  @HttpCode(200)
  @Roles("owner", "admin")
  resubscribe(@ZParams(ChannelParams) p: ChannelParamsT): Promise<ChannelHealth> {
    return this.health.get(p.channelId, { force: true, autoResubscribe: true });
  }
}

