"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Settings } from "lucide-react";
import { getMeeshoAccountsSnapshot, parseMeeshoAccounts, selectMeeshoAccount, subscribeMeeshoAccounts } from "@/lib/meesho-accounts";
import { useMeeshoExtension } from "./MeeshoExtensionStatus";

export default function MeeshoAccountPicker() {
  const snapshot = useSyncExternalStore(subscribeMeeshoAccounts, getMeeshoAccountsSnapshot, () => "");
  const { accounts, selectedId } = parseMeeshoAccounts(snapshot);
  const connection = useMeeshoExtension();
  const [error, setError] = useState("");
  const connected = connection.phase === "connected";
  const status = connected ? "Meesho connected" : connection.phase === "checking" ? "Connecting to Meesho" : "Meesho disconnected";

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
      <span role="status" className={connected ? "inline-flex items-center gap-1.5 font-semibold text-emerald-700" : "inline-flex items-center gap-1.5 font-medium text-slate-600"}>
        <span aria-hidden="true" className={connected ? "h-2 w-2 rounded-full bg-emerald-500" : "h-2 w-2 rounded-full bg-slate-400"} />
        {status}
      </span>
      <select aria-label="Meesho upload account" value={selectedId} onChange={event => {
        try { selectMeeshoAccount(event.target.value); setError(""); }
        catch (cause) { setError(cause instanceof Error ? cause.message : "Could not change the Meesho account."); }
      }} className="min-h-9 w-40 max-w-full truncate rounded-lg border border-slate-300 bg-white px-2.5 font-medium text-slate-800 focus-visible:outline-2 focus-visible:outline-violet-600">
        <option value="">Universal Meesho</option>
        {selectedId && !accounts.some(account => account.sellerId === selectedId) && <option value={selectedId} disabled>Unavailable account</option>}
        {accounts.map(account => <option key={account.sellerId} value={account.sellerId}>{account.name}</option>)}
      </select>
      <Link href="/settings/meesho" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 font-semibold text-slate-700 hover:bg-violet-50 hover:text-violet-700">
        <Settings size={15} aria-hidden="true" /> Settings
      </Link>
      {error && <p role="alert" className="basis-full text-rose-700">{error}</p>}
    </div>
  );
}
