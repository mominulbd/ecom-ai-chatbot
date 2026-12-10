import { Controller, Get, Patch } from "@nestjs/common";
import { PlaybookParams, UpdatePlaybookBody, type Playbook, type PlaybooksResponse } from "@ecom/contracts";
import type { z } from "zod";
import { Roles } from "../../common/decorators.js";
import { ZBody, ZParams } from "../../common/zod.js";
import { PlaybooksService } from "./playbooks.service.js";

@Controller("playbooks")
export class PlaybooksController {
  constructor(private readonly playbooks: PlaybooksService) {}

  @Get()
  list(): Promise<PlaybooksResponse> {
    return this.playbooks.list();
  }

  /** `config` is re-validated against the key's own schema (PLAYBOOK_CONFIG_SCHEMAS) in the service. */
  @Patch(":key")
  @Roles("owner", "admin")
  update(@ZParams(PlaybookParams) p: z.infer<typeof PlaybookParams>, @ZBody(UpdatePlaybookBody) body: UpdatePlaybookBody): Promise<Playbook> {
    return this.playbooks.update(p.key, body);
  }
}
