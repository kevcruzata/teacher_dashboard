"use client";

import { useEffect, useState } from "react";
import { loadTemplateMap, type TemplateMap } from "./template-map";

/** The input map of one official file. null while loading. */
export function useTemplateMap(template: string) {
  const [loaded, setLoaded] = useState<{ template: string; map: TemplateMap } | null>(null);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    loadTemplateMap(template).then(
      (map) => {
        if (!current) return;
        setLoaded({ template, map });
        setFailedFor(null);
      },
      () => current && setFailedFor(template),
    );
    return () => {
      current = false;
    };
  }, [template, attempt]);
  return {
    map: loaded?.template === template ? loaded.map : null,
    failed: failedFor === template,
    retry: () => {
      setFailedFor(null);
      setAttempt((n) => n + 1);
    },
  };
}
