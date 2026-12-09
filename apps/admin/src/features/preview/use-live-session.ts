'use client';

import type { LivePreviewKind } from '@ephoenix/content/live-preview';
import { useCallback, useEffect, useRef } from 'react';
import { mintLivePreviewSession } from '@/features/publishing/live-preview';
import type { TokenSource } from './frame-link';

/** Renew the session this long before it runs out. */
const RENEW_MARGIN_MS = 2 * 60 * 1000;

/**
 * The live preview session for one item, shared by every frame that renders it: minted on mount
 * (so the first render does not wait), renewed when it is close to running out or when a frame
 * reports it expired, and minted once however many frames ask at the same moment.
 */
export function useLiveSession(kind: LivePreviewKind, itemKey: string): TokenSource {
  const session = useRef<{ token: string; expiresAt: number } | null>(null);
  const minting = useRef<Promise<string | { error: string }> | null>(null);

  const getToken = useCallback<TokenSource>(
    async (force) => {
      const current = session.current;
      if (!force && current && current.expiresAt - Date.now() > RENEW_MARGIN_MS)
        return current.token;
      if (!minting.current) {
        const mint = async () => {
          const res = await mintLivePreviewSession(kind, itemKey);
          minting.current = null;
          if (!res.ok) return { error: res.error };
          session.current = res.data;
          return res.data.token;
        };
        minting.current = mint();
      }
      return minting.current;
    },
    [kind, itemKey]
  );

  useEffect(() => {
    void getToken(false);
  }, [getToken]);

  return getToken;
}
