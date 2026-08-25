import type { z } from "zod";
import { ApiError } from "./errors";

/**
 * Parses a database response through its schema, or throws `invalid_response`.
 *
 * Nothing in this package returns unparsed data. A shape drift — a dropped column, a renamed
 * field, a nullable that became null — fails here, at the boundary, with the context of which
 * query produced it.
 */
export function parseOrThrow<TSchema extends z.ZodType>(
  schema: TSchema,
  value: unknown,
  context: string,
): z.infer<TSchema> {
  const result = schema.safeParse(value);
  if (!result.success) {
    return neverReturns(context, result.error);
  }
  return result.data;
}

/** Same, for a list. Reports the index of the first row that failed. */
export function parseListOrThrow<TSchema extends z.ZodType>(
  schema: TSchema,
  values: unknown[],
  context: string,
): Array<z.infer<TSchema>> {
  return values.map((value, index) => parseOrThrow(schema, value, `${context}[${index}]`));
}

function neverReturns(context: string, error: z.ZodError): never {
  const issue = error.issues[0];
  const where =
    issue === undefined ? "" : ` at ${issue.path.join(".") || "<root>"}: ${issue.message}`;
  throw new ApiError("invalid_response", `${context} returned an unexpected shape${where}`, error);
}
