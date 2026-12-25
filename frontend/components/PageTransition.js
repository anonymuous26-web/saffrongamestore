"use client";

import { usePathname } from "next/navigation";

export default function PageTransition({ children }) {
  const pathname = usePathname();

  return (
    <div key={pathname} className="flex-1 animate-page-enter min-w-0">
      {children}
    </div>
  );
}
