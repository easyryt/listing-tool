"use client";

import { CloudUpload, FileJson, FileText, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { importShipments, saveShipments, validateFiles } from "@/lib/claim-shipments/client";
import { readMargynBackup } from "@/lib/claim-shipments/margyn-backup";
import { readLegacyShipments } from "@/lib/claim-shipments/store";
import { CLAIM_BATCH_MAX_MB, CLAIM_FILE_MAX_MB, type ImportReport } from "@/lib/claim-shipments/types";

type UploadReport = Omit<ImportReport, "pages"> & { pages: number | null };

export default function UploadShipments({ openSaved }: { openSaved: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const backupInput = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [report, setReport] = useState<UploadReport | null>(null);

  const [legacyCount, setLegacyCount] = useState(0);

  useEffect(() => {
    let active = true;
    void readLegacyShipments().then(records => { if (active) setLegacyCount(records.length); }).catch(() => {});
    return () => { active = false; };
  }, []);

  function choose(selection: File[]) {
    if (!selection.length) return;
    const next = [...new Map([...files, ...selection].map(file => [JSON.stringify([file.name, file.size, file.lastModified]), file])).values()];
    const issue = validateFiles(next);
    setError(issue);
    if (!issue) { setFiles(next); setReport(null); }
  }

  async function save() {
    setProgress("Preparing import…");
    setError("");
    setReport(null);
    try {
      const result = await importShipments(files, setProgress);
      setReport(result);
      setFiles([]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not import shipments.");
    } finally { setProgress(""); }
  }

  async function moveExisting(file?: File) {
    setProgress("Preparing shipment migration…");
    setError("");
    setReport(null);
    try {
      const records = file ? await readMargynBackup(file) : await readLegacyShipments();
      const counts = await saveShipments(records, setProgress);
      setReport({ ...counts, pages: null, issues: [] });
      if (!file && !counts.conflicts) setLegacyCount(0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not move existing shipments to the database.");
    } finally { setProgress(""); }
  }
  return <section className="shipment-card space-y-5">
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Upload shipping labels</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">Import Meesho label PDFs to link each AWB to its Listing Tool SKU. Shipments are saved in the shared database and appear in Listing Tool and Margyn.</p>
    </div>
    <div className={`shipment-drop ${dragging ? "shipment-drop-active" : ""}`}
      onDragOver={event => { event.preventDefault(); if (!progress) setDragging(true); }}
      onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={event => {
        event.preventDefault(); setDragging(false);
        if (!progress) choose(Array.from(event.dataTransfer.files));
      }}>
      <span className="shipment-drop-icon"><CloudUpload aria-hidden="true" size={26} /></span>
      <h2 className="font-semibold text-slate-950">Drop shipping-label PDFs here</h2>
      <p className="text-sm text-slate-600">Up to {CLAIM_FILE_MAX_MB} MB per PDF and {CLAIM_BATCH_MAX_MB} MB per batch</p>
      <input ref={input} type="file" accept=".pdf,application/pdf" multiple hidden aria-label="Choose shipping-label PDFs"
        onChange={event => { choose(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
      <button className="shipment-button" type="button" disabled={!!progress} onClick={() => input.current?.click()}>Choose PDFs</button>
    </div>
    {files.length > 0 && <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4" aria-label="Selected PDFs">
      {files.map((file, index) => <li key={index} className="flex items-center gap-3 py-2 text-sm">
        <FileText size={17} className="shrink-0 text-violet-600" aria-hidden="true" />
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{file.name}</span>
        <span className="shrink-0 tabular-nums text-slate-500">{Math.ceil(file.size / 1024)} KB</span>
        <button className="shipment-button !min-h-9 !px-2" type="button" disabled={!!progress} aria-label={`Remove ${file.name}`}
          onClick={() => { setFiles(previous => previous.filter((_, i) => index !== i)); setError(""); }}><X size={16} aria-hidden="true" /></button>
      </li>)}
    </ul>}
    <div className="flex flex-wrap items-center gap-3">
      <button className="shipment-button shipment-primary" type="button" onClick={() => void save()} disabled={!files.length || !!progress}>Import and save</button>
      {progress && <p className="text-sm text-slate-600" role="status">{progress}</p>}
    </div>
    <section aria-labelledby="margyn-import-title" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="min-w-0 flex-1">
        <h2 id="margyn-import-title" className="text-sm font-semibold text-slate-950">Bring over shipments from Margyn</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">Choose Margyn’s older shipment file to move its AWBs and SKUs to the shared database.</p>
        <p className="mt-1 text-xs text-slate-600 [overflow-wrap:anywhere]"><code>%APPDATA%\Margyn\claim\shipments.json</code></p>
      </div>
      <input ref={backupInput} type="file" accept=".json,application/json" hidden aria-label="Choose Margyn shipment file"
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void moveExisting(file);
        }} />
      <button className="shipment-button" type="button" disabled={!!progress} onClick={() => backupInput.current?.click()}>
        <FileJson size={17} aria-hidden="true" /> Import Margyn shipments
      </button>
    </section>
    {legacyCount > 0 && <button className="shipment-button" type="button" disabled={!!progress} onClick={() => void moveExisting()}>
      Move {legacyCount} older browser shipments to the database
    </button>}
    {error && <p className="shipment-error" role="alert">{error}</p>}
    {report && <div className="rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-slate-800">
      <p role="status" className="font-semibold">{report.saved} saved · {report.updated} updated · {report.duplicates} duplicates{report.pages !== null && ` · ${report.pages} pages read`}</p>
      {report.conflicts > 0 && <p className="mt-2">{report.conflicts} shipment(s) had different order details for an existing AWB. Review those shipments before importing again.</p>}
      {report.catalogUnavailable && <p className="mt-2">The catalog was unavailable. Open a shipment and select Retry SKU matching.</p>}
      {report.issues.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 [overflow-wrap:anywhere]">{report.issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>}
      <button className="shipment-button mt-3" type="button" onClick={openSaved}>View saved shipments</button>
    </div>}
  </section>;
}
