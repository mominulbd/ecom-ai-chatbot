import { Module } from "@nestjs/common";
import { HomeController } from "./home.controller.js";
import { HomeService } from "./home.service.js";

/** Home dashboard: 4 KPI tiles and the setup checklist. Recent conversations come from the inbox endpoints. */
@Module({
  controllers: [HomeController],
  providers: [HomeService],
})
export class HomeModule {}
