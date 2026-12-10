import { Body, Injectable, Param, Query, type ArgumentMetadata, type PipeTransform } from "@nestjs/common";
import { z } from "zod";
import { AppError, issuesToFields } from "@ecom/shared";

/**
 * Validation with zod schemas from @ecom/contracts. Two equivalent styles:
 *
 * 1. Explicit (preferred):
 *      @Post() create(@ZBody(CreateProductBody) body: CreateProductBody, @ZQuery(ProductListQuery) q: ProductListQuery)
 *
 * 2. DTO classes picked up by the global ZodValidationPipe:
 *      class CreateProductDto extends createZodDto(CreateProductBody) {}
 *      @Post() create(@Body() body: CreateProductDto)
 *
 * Failures throw AppError VALIDATION_FAILED (HTTP 422) with a `fields` map.
 */

const ZOD_SCHEMA = Symbol.for("ecom.zodSchema");

export interface ZodDtoClass<S extends z.ZodType = z.ZodType> {
  new (): z.infer<S>;
  [ZOD_SCHEMA]: S;
  schema: S;
}

/** Creates a class carrying a zod schema; the global pipe validates parameters typed with it. */
export function createZodDto<S extends z.ZodType>(schema: S): ZodDtoClass<S> {
  class ZodDto {
    static readonly [ZOD_SCHEMA] = schema;
    static readonly schema = schema;
  }
  return ZodDto as unknown as ZodDtoClass<S>;
}

export function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown, where = "body"): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new AppError("VALIDATION_FAILED", `Invalid ${where}`, { fields: issuesToFields(result.error.issues) });
  }
  return result.data;
}

/** Pipe for a specific schema. */
@Injectable()
export class ZodPipe<S extends z.ZodType> implements PipeTransform<unknown, z.infer<S>> {
  constructor(
    private readonly schema: S,
    private readonly where: string = "request",
  ) {}
  transform(value: unknown): z.infer<S> {
    return parseOrThrow(this.schema, value, this.where);
  }
}

/** Global pipe: validates params whose metatype is a createZodDto class; passes everything else through. */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    const meta = metadata.metatype as Partial<ZodDtoClass> | undefined;
    const schema = meta?.[ZOD_SCHEMA];
    if (!schema) return value;
    return parseOrThrow(schema, value, metadata.type === "custom" ? "request" : metadata.type);
  }
}

export const ZBody = <S extends z.ZodType>(schema: S) => Body(new ZodPipe(schema, "body"));
export const ZQuery = <S extends z.ZodType>(schema: S) => Query(new ZodPipe(schema, "query"));
export const ZParams = <S extends z.ZodType>(schema: S) => Param(new ZodPipe(schema, "params"));
