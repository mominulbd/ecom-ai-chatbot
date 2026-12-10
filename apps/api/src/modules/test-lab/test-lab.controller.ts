import { Controller, Delete, Get, Post } from "@nestjs/common";
import {
  CreateTestSessionBody,
  TestLabMessageBody,
  TestSessionParams,
  type OkResponse,
  type TestLabMessageResponse,
  type TestSession,
  type TestSessionDetail,
} from "@ecom/contracts";
import type { z } from "zod";
import { ZBody, ZParams } from "../../common/zod.js";
import { TestLabService } from "./test-lab.service.js";

type SessionParams = z.infer<typeof TestSessionParams>;

/** /api/v1/test-lab — sandbox chat as a customer (never sends to Meta, never writes orders). */
@Controller("test-lab/sessions")
export class TestLabController {
  constructor(private readonly lab: TestLabService) {}

  @Post()
  create(@ZBody(CreateTestSessionBody) body: CreateTestSessionBody): Promise<TestSession> {
    return this.lab.create(body);
  }

  @Get(":sessionId")
  get(@ZParams(TestSessionParams) p: SessionParams): Promise<TestSessionDetail> {
    return this.lab.get(p.sessionId);
  }

  @Post(":sessionId/messages")
  send(@ZParams(TestSessionParams) p: SessionParams, @ZBody(TestLabMessageBody) body: TestLabMessageBody): Promise<TestLabMessageResponse> {
    return this.lab.send(p.sessionId, body);
  }

  @Delete(":sessionId")
  remove(@ZParams(TestSessionParams) p: SessionParams): Promise<OkResponse> {
    return this.lab.remove(p.sessionId);
  }
}
