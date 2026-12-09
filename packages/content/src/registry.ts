import type { z } from 'zod';
import type { FieldDef } from './fields';

/**
 * A page block: its stored shape (`schema`, the authority on both sides),
 * the admin form (`fields`) and the name editors see (`label`). The blocks
 * themselves are in ./blocks.ts (`blockRegistry`).
 */
export interface BlockDefinition<T extends string = string, S extends z.ZodType = z.ZodType> {
  type: T;
  label: string;
  schema: S;
  fields: FieldDef[];
}

/** Identity helper that keeps the literal `type` and schema types. */
export function defineBlock<T extends string, S extends z.ZodType>(
  block: BlockDefinition<T, S>
): BlockDefinition<T, S> {
  return block;
}

/** The definition for a stored block type in `registry`, ignoring inherited keys. */
export function getBlockDefinition(
  type: string,
  registry: Readonly<Record<string, BlockDefinition>>
): BlockDefinition | undefined {
  return Object.hasOwn(registry, type) ? registry[type] : undefined;
}
