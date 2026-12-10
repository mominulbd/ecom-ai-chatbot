import { Controller, Get } from "@nestjs/common";
import type { TutorialsResponse } from "@ecom/contracts";
import { UserScope } from "../../common/decorators.js";
import { TutorialsService } from "./tutorials.service.js";

/** GET /api/v1/tutorials — published setup videos (signed-in users, no workspace needed). */
@Controller("tutorials")
export class TutorialsController {
  constructor(private readonly tutorials: TutorialsService) {}

  @Get()
  @UserScope()
  list(): Promise<TutorialsResponse> {
    return this.tutorials.listPublished();
  }
}
