import { Controller, Get, Headers, HttpCode, Patch, Post } from "@nestjs/common";
import {
  CreateOrderBody,
  OrderListQuery,
  OrderParams,
  OrderQuoteBody,
  UpdateOrderBody,
  UpdateOrderStatusBody,
  type Order,
  type OrderCounts,
  type OrderPage,
  type OrderQuoteResponse,
} from "@ecom/contracts";
import { AppError } from "@ecom/shared";
import { ZBody, ZParams, ZQuery } from "../../common/zod.js";
import { OrdersService } from "./orders.service.js";

const IDEMPOTENCY_KEY = /^[\w.:-]{8,128}$/;

/** Orders: list/filter, counts, quote, manual create, edit, status transitions (all workspace members). */
@Controller("orders")
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  list(@ZQuery(OrderListQuery) q: OrderListQuery): Promise<OrderPage> {
    return this.orders.list(q);
  }

  @Get("counts")
  counts(): Promise<OrderCounts> {
    return this.orders.counts();
  }

  @Post("quote")
  @HttpCode(200)
  quote(@ZBody(OrderQuoteBody) body: OrderQuoteBody): Promise<OrderQuoteResponse> {
    return this.orders.quote(body);
  }

  @Post()
  create(@ZBody(CreateOrderBody) body: CreateOrderBody, @Headers("idempotency-key") idempotencyKey?: string): Promise<Order> {
    if (idempotencyKey !== undefined && !IDEMPOTENCY_KEY.test(idempotencyKey)) {
      throw AppError.badRequest("Invalid Idempotency-Key header");
    }
    return this.orders.create(body, idempotencyKey);
  }

  @Get(":orderId")
  get(@ZParams(OrderParams) p: { orderId: string }): Promise<Order> {
    return this.orders.get(p.orderId);
  }

  @Patch(":orderId")
  update(@ZParams(OrderParams) p: { orderId: string }, @ZBody(UpdateOrderBody) body: UpdateOrderBody): Promise<Order> {
    return this.orders.update(p.orderId, body);
  }

  @Post(":orderId/status")
  @HttpCode(200)
  status(@ZParams(OrderParams) p: { orderId: string }, @ZBody(UpdateOrderStatusBody) body: UpdateOrderStatusBody): Promise<Order> {
    return this.orders.changeStatus(p.orderId, body);
  }
}
