import { useEffect, useState } from "react";
import { API_BASE, authHeaders } from "../../../config/api";

/**
 * The uploaded original, fetched with the login token (an <img src> can't send it)
 * and exposed as an object URL plus the raw bytes (pdf.js wants those).
 */
export function useOriginal(fileId: string, enabled: boolean) {
  const [state, setState] = useState<{ url: string | null; bytes: ArrayBuffer | null; error: boolean }>({
    url: null,
    bytes: null,
    error: false,
  });

  useEffect(() => {
    if (!enabled) return;
    let url: string | null = null;
    let cancelled = false;
    fetch(`${API_BASE}/api/workspace/files/${fileId}/original`, { headers: authHeaders() })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        const bytes = await blob.arrayBuffer();
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setState({ url, bytes, error: false });
      })
      .catch(() => !cancelled && setState({ url: null, bytes: null, error: true }));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [fileId, enabled]);

  return state;
}
