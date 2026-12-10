import { Module } from "@nestjs/common";
import { ContactsController } from "./contacts.controller.js";
import { ContactsService } from "./contacts.service.js";

/** Contacts (customers): list, profile, edit (name, phone, address, district, notes), order history. */
@Module({
  controllers: [ContactsController],
  providers: [ContactsService],
  exports: [ContactsService],
})
export class ContactsModule {}
