import { Controller, Get, Patch } from "@nestjs/common";
import { z } from "zod";
import { ContactListQuery, ContactParams, UpdateContactBody, type ContactDetail, type ContactPage } from "@ecom/contracts";
import { ZBody, ZParams, ZQuery } from "../../common/zod.js";
import { ContactsService } from "./contacts.service.js";

/** /api/v1/contacts */
@Controller("contacts")
export class ContactsController {
  constructor(private readonly contacts: ContactsService) {}

  @Get()
  list(@ZQuery(ContactListQuery) q: ContactListQuery): Promise<ContactPage> {
    return this.contacts.list(q);
  }

  @Get(":contactId")
  get(@ZParams(ContactParams) p: z.infer<typeof ContactParams>): Promise<ContactDetail> {
    return this.contacts.get(p.contactId);
  }

  @Patch(":contactId")
  update(@ZParams(ContactParams) p: z.infer<typeof ContactParams>, @ZBody(UpdateContactBody) body: UpdateContactBody): Promise<ContactDetail> {
    return this.contacts.update(p.contactId, body);
  }
}
