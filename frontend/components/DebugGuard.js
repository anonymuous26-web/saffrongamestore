"use client";

import { useEffect } from "react";

export default function DebugGuard() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;

    function handleKeyDown(e) {
      const key = (e.key || "").toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      if (e.key === "F12" || e.keyCode === 123) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      if (ctrlOrMeta && e.shiftKey && (key === "i" || key === "j" || key === "c")) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      if (e.metaKey && e.altKey && (key === "i" || key === "j" || key === "c" || key === "u")) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      if (ctrlOrMeta && !e.shiftKey && key === "u") {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    }

    function handleContextMenu(e) {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      e.preventDefault();
    }

    window.addEventListener("keydown", handleKeyDown, true);
    document.addEventListener("contextmenu", handleContextMenu, true);

    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      document.removeEventListener("contextmenu", handleContextMenu, true);
    };
  }, []);

  return null;
}
