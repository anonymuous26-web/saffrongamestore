"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wrench } from "lucide-react";
import { apiUrl } from "@/lib/api";

export default function MaintenanceGate({ children }) {
  const pathname = usePathname();
  const isAdminPath = pathname?.startsWith("/admin");

  const [maintenance, setMaintenance] = useState(null);

  useEffect(() => {
    if (isAdminPath) return;
    let active = true;

    fetch(apiUrl("/api/storefront"), { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.maintenanceMode) return;
        setMaintenance(data.maintenanceMode);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isAdminPath, pathname]);

  if (!isAdminPath && maintenance?.enabled) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#0B0B0D] px-4 py-12 text-center text-[#F5F5F5]">
        <div className="w-full max-w-lg rounded-2xl border border-[#303034] bg-[#171719] p-8 shadow-2xl">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FF6A00]/15 text-[#FF6A00]">
            <Wrench className="h-7 w-7" />
          </div>

          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#FF6A00]">
            Saffron Game Store
          </p>

          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
            {maintenance.title || "Store Under Maintenance"}
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-[#A7A7AF] sm:text-base">
            {maintenance.message ||
              "We are currently performing scheduled maintenance. Please check back shortly."}
          </p>

          <div className="mt-6 border-t border-[#303034] pt-4 text-xs text-[#A7A7AF]">
            <Link href="/admin" className="hover:text-[#FF6A00] transition">
              Admin Access
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return children;
}
