import { Controller, Get } from "@nestjs/common";
import { HomeKpisQuery, type HomeKpis, type SetupChecklist } from "@ecom/contracts";
import { ZQuery } from "../../common/zod.js";
import { HomeService } from "./home.service.js";

/** /api/v1/home/* — merchant Home dashboard (any member of the workspace). */
@Controller("home")
export class HomeController {
  constructor(private readonly home: HomeService) {}

  @Get("kpis")
  kpis(@ZQuery(HomeKpisQuery) q: { range: HomeKpis["range"] }): Promise<HomeKpis> {
    return this.home.kpis(q.range);
  }

  @Get("setup")
  setup(): Promise<SetupChecklist> {
    return this.home.setup();
  }
}
