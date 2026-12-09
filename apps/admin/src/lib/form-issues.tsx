'use client';

import { createContext, useContext } from 'react';

/**
 * What the editor's last failed save found, for the fields to show it: the problems by field name
 * (kept current as they are fixed), and the one being shown, which the parts that hide it (a
 * folded item, the Design tab) open themselves for. Outside an editor there are none.
 */

/** Where a problem is: its field's name (as the form writes it) and, in a section, its tab. */
export interface IssueSpot {
  path: string;
  tab: 'content' | 'design' | null;
}

/** The problem being shown; `nonce` tells two requests to show the same one apart. */
export interface IssueTarget extends IssueSpot {
  nonce: number;
}

export interface FormIssues {
  /** The messages for each field name holding a problem. */
  byPath: ReadonlyMap<string, readonly string[]>;
  /** Every problem's place, in screen order. */
  spots: readonly IssueSpot[];
  /** The problem being shown. */
  target: IssueTarget | null;
}

const NONE: FormIssues = { byPath: new Map(), spots: [], target: null };
const NO_MESSAGES: readonly string[] = [];

export const FormIssuesContext = createContext<FormIssues>(NONE);

export const useIssueContext = () => useContext(FormIssuesContext);

/** Whether `path` is `name` itself or a field inside it. */
export const isWithin = (path: string, name: string) =>
  path === name || path.startsWith(`${name}.`) || path.startsWith(`${name}[`);

/** The messages for problems at exactly this field. */
export function useIssueMessages(name: string): readonly string[] {
  return useContext(FormIssuesContext).byPath.get(name) ?? NO_MESSAGES;
}

/** The messages for problems at a field (`at`) and inside it (`inside`: tag items, a rich text's links). */
export function issuesAt(issues: FormIssues, name: string) {
  const at: string[] = [];
  const inside: string[] = [];
  for (const [path, messages] of issues.byPath) {
    if (path === name) at.push(...messages);
    else if (isWithin(path, name)) inside.push(...messages);
  }
  return { at, inside };
}
