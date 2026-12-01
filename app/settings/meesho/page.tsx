"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { ExternalLink, Store } from "lucide-react";
import MeeshoExtensionStatus, { useMeeshoExtension } from "@/components/MeeshoExtensionStatus";
import { getMeeshoAccountsSnapshot, meeshoUploadPage, parseMeeshoAccounts, removeMeeshoAccount, saveMeeshoAccount, subscribeMeeshoAccounts } from "@/lib/meesho-accounts";
import { MEESHO_SUPPLIER_HOME } from "@/lib/meesho-upload-contract";

const inputClass = "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-violet-600 focus:ring-1 focus:ring-violet-600";
const secondaryButton = "rounded-lg px-3 py-2 text-sm font-semibold hover:bg-slate-100";

export default function MeeshoSettingsPage() {
  const snapshot = useSyncExternalStore(subscribeMeeshoAccounts, getMeeshoAccountsSnapshot, () => "");
  const { accounts, selectedId } = parseMeeshoAccounts(snapshot);
  const selected = accounts.find(account => account.sellerId === selectedId);
  const connection = useMeeshoExtension();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [editingId, setEditingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const nameInput = useRef<HTMLInputElement>(null);

  function resetForm() {
    setName("");
    setUrl("");
    setEditingId("");
    setError("");
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    try {
      saveMeeshoAccount(name, url, editingId);
      setNotice(editingId ? "Account updated." : "Account saved. Select it in the header to use it for uploads.");
      resetForm();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this account.");
    }
  }

  function remove(sellerId: string) {
    setNotice("");
    setError("");
    try {
      removeMeeshoAccount(sellerId);
      if (editingId === sellerId) resetForm();
      setNotice(selectedId === sellerId ? "Account removed. New uploads use Universal Meesho." : "Account removed.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove this account.");
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Meesho settings</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Save your seller accounts in this browser and choose which one to use for image uploads in the header.</p>
      </header>

      <section aria-labelledby="meesho-connection" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <h2 id="meesho-connection" className="font-semibold text-slate-900">Chrome connection</h2>
            <MeeshoExtensionStatus connection={connection} />
          </div>
          <a href={selected ? meeshoUploadPage(selected.sellerId) : MEESHO_SUPPLIER_HOME} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50">
            Open Meesho <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>
      </section>

      <section aria-labelledby="saved-meesho-accounts" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 id="saved-meesho-accounts" className="flex items-center gap-2 text-lg font-semibold text-slate-900">
          <Store size={19} className="text-violet-700" aria-hidden="true" /> Saved accounts
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Universal Meesho detects the seller from your signed-in Chrome profile. A saved account opens that seller’s upload page.</p>
        {accounts.length ? <ul className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200">
          {accounts.map(account => (
            <li key={account.sellerId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-slate-900">{account.name}{selectedId === account.sellerId && <span className="ml-2 text-xs font-medium text-emerald-700">Selected</span>}</p>
                <p className="mt-0.5 break-all text-xs text-slate-600">Seller {account.sellerId}</p>
              </div>
              <div className="flex items-center">
                <button type="button" aria-label={"Edit " + account.name} className={secondaryButton + " text-violet-700"} onClick={() => {
                  setEditingId(account.sellerId); setName(account.name); setUrl(meeshoUploadPage(account.sellerId)); setError(""); setNotice("");
                  nameInput.current?.focus();
                }}>Edit</button>
                <button type="button" aria-label={"Remove " + account.name} className={secondaryButton + " text-rose-700"} onClick={() => remove(account.sellerId)}>Remove</button>
              </div>
            </li>
          ))}
        </ul> : <p className="mt-4 text-sm text-slate-500">No seller accounts saved yet.</p>}

        <form onSubmit={save} className="mt-6 space-y-4 border-t border-slate-200 pt-5">
          <h3 className="font-semibold text-slate-900">{editingId ? "Edit account" : "Add an account"}</h3>
          <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
            <label className="text-sm font-medium text-slate-800">Account name
              <input ref={nameInput} required maxLength={60} value={name} onChange={event => setName(event.target.value)} placeholder="Store name" className={inputClass} />
            </label>
            <label className="text-sm font-medium text-slate-800">Meesho seller URL
              <input required type="url" value={url} onChange={event => setUrl(event.target.value)} placeholder="Paste your seller dashboard or upload URL" className={inputClass} />
            </label>
          </div>
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
          <div className="flex items-center gap-2">
            <button type="submit" className="rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800">{editingId ? "Save changes" : "Save account"}</button>
            {editingId && <button type="button" onClick={resetForm} className={secondaryButton}>Cancel</button>}
          </div>
        </form>
      </section>
    </main>
  );
}
