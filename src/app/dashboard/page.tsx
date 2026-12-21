"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

function getRoleFromToken(token: string | null): string | null {
  if (!token) return null;

  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded)) as {
      role?: unknown;
      exp?: unknown;
    };

    if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
      return null;
    }

    return typeof payload.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

export default function Dashboard() {
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem("token");
    const role = getRoleFromToken(token);

    if (!role) {
      router.replace("/login");
      return;
    }

    if (role === "WORKER") {
      router.replace("/worker");
      return;
    }

    if (role === "CUSTOMER") {
      router.replace("/dashboard/customer");
      return;
    }

    router.replace("/login");
  }, [router]);

  return (
    <div className="flex min-h-[calc(100vh-64px)] items-center justify-center p-10 text-sm text-gray-500">
      Redirecting to your dashboard...
    </div>
  );
}
