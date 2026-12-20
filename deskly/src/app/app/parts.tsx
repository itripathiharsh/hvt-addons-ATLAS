"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, toast } from "@/components/client";
import { IconCheck } from "@/components/Icons";

export function CheckInButton({ deskId, label = "Check in now", big }: { deskId?: string; label?: string; big?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className={`btn btn-primary btn-block ${big ? "btn-lg" : ""}`}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await api<{ desk: { code: string }; already: boolean }>("/api/app/checkin", { method: "POST", json: { deskId: deskId ?? null } });
          toast(r.already ? `You’re already checked in at ${r.desk.code}.` : `Checked in at ${r.desk.code}. The desk is held for the day.`);
          router.refresh();
        } catch (e) {
          toast((e as Error).message, "error");
        } finally {
          setBusy(false);
        }
      }}
    >
      <IconCheck /> {busy ? "Checking in…" : label}
    </button>
  );
}
