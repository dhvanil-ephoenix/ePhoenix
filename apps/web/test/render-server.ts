import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

type Component = (props: unknown) => ReactNode | Promise<ReactNode>;

/**
 * Resolves a server tree for unit tests: async server components are awaited in place (no Suspense
 * streaming). Components listed in `client` are left for React to render, so their hooks run.
 */
export async function resolveServerTree(
  node: ReactNode,
  client: readonly unknown[] = []
): Promise<ReactNode> {
  if (Array.isArray(node))
    return Promise.all(node.map((child) => resolveServerTree(child, client)));
  if (!node || typeof node !== 'object' || !('type' in node)) return node;
  const element = node as ReactElement<{ children?: ReactNode }>;
  if (typeof element.type === 'function' && !client.includes(element.type)) {
    return resolveServerTree(await (element.type as Component)(element.props), client);
  }
  const children = element.props?.children;
  return {
    ...element,
    props: {
      ...element.props,
      children: children === undefined ? children : await resolveServerTree(children, client)
    }
  };
}

/** Static HTML of a server tree (see resolveServerTree). */
export async function renderServer(node: ReactNode, client: readonly unknown[] = []) {
  return renderToStaticMarkup((await resolveServerTree(node, client)) as ReactElement);
}
