'use client';

import { useEffect } from 'react';

/** Sets the tab title for pages whose name is only known after loading (docs: "Page titles"). */
export function useDocumentTitle(title: string | undefined): void {
  useEffect(() => {
    if (title) document.title = `${title} · FilesVault`;
  }, [title]);
}
