'use client';

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { FormIssues, IssueTarget } from '@/lib/form-issues';
import { payloadIssues, type EditableKind } from '@/features/publishing/entities';
import { ancestors, issuesFrom, type Issue, type RawIssue } from './issues';
import { revealField } from './reveal';

const NO_ISSUES: Issue[] = [];

/** The form's own rules: anything with a zod-style `safeParse`. */
interface FormRules {
  safeParse: (value: unknown) => { success: boolean; error?: { issues: RawIssue[] } };
}

/**
 * What needs fixing before an editor's item can be saved. Nothing until a save fails; from then on
 * the list is checked again as the form changes (the form's rules and every rule a save checks),
 * so it shrinks as things are fixed, until a save goes through (`clear`). It is the one list the
 * editor shows: it does not depend on which fields happen to be on screen.
 */
export function useFormIssues({
  kind,
  rules,
  values,
  side
}: {
  kind: EditableKind;
  rules: FormRules;
  values: unknown;
  /** The fields in the side panel, which are listed last. */
  side: ReadonlySet<string>;
}) {
  const check = useCallback(
    (value: unknown): Issue[] => {
      const form = rules.safeParse(value);
      const raw = [
        ...(form.success ? [] : (form.error?.issues ?? [])),
        ...payloadIssues(kind, value)
      ];
      return issuesFrom(raw, value, kind, side);
    },
    [kind, rules, side]
  );

  const [active, setActive] = useState(false);
  const deferred = useDeferredValue(values);
  const issues = useMemo(() => (active ? check(deferred) : NO_ISSUES), [active, check, deferred]);

  // The problem being shown (the parts that hide it open themselves).
  const [target, setTarget] = useState<IssueTarget | null>(null);

  const context = useMemo<FormIssues>(() => {
    const byPath = new Map<string, string[]>();
    for (const issue of issues)
      byPath.set(issue.path, [...(byPath.get(issue.path) ?? []), issue.message]);
    const spots = issues.map(({ path, tab }) => ({ path, tab }));
    return { byPath, spots, target };
  }, [issues, target]);

  /** A save failed: lists what is wrong with `value` (what it tried to save), and returns it. */
  const fail = (value: unknown): Issue[] => {
    setActive(true);
    return check(value);
  };

  // Taking the editor to a problem: the parts that hide it open themselves for `target`, then the
  // field is waited for and shown.
  const shown = useRef(0);
  const stopReveal = useRef<(() => void) | null>(null);
  useEffect(() => () => stopReveal.current?.(), []);
  /** Opens what hides `issue` (a tab, a folded item), then scrolls to, focuses and flashes it. */
  const show = (issue: Issue, root: () => ParentNode | null) => {
    shown.current += 1;
    setTarget({ path: issue.path, tab: issue.tab, nonce: shown.current });
    stopReveal.current?.();
    stopReveal.current = revealField(root, ancestors(issue.segments));
  };

  /** A save is going through: nothing to show until another fails. */
  const clear = () => setActive(false);

  /** Whether `value` breaks a rule only a save checks (the form's own rules passed). */
  const saveIssues = (value: unknown): Issue[] =>
    issuesFrom(payloadIssues(kind, value), value, kind, side);

  return { issues, context, fail, clear, saveIssues, show };
}
