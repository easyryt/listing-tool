"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Archive, ChevronLeft, ChevronRight, ClipboardCheck, FileText, Search, Upload } from "lucide-react";
import MeeshoClaims, { type MeeshoClaimsHandle } from "@/components/MeeshoClaims";
import { openShipment, readShipments, refreshShipment } from "@/lib/claim-shipments/client";
import type { ClaimFilter, ClaimRecord, SavedShipmentsPage } from "@/lib/claim-shipments/types";
import UploadShipments from "./upload";
import ShipmentProduct, { matchLabels } from "./product";

const tabs = [
  { id: "editor", name: "Claim editor", icon: FileText },
  { id: "upload", name: "Upload", icon: Upload },
  { id: "saved", name: "Saved shipments", icon: Archive },
] as const;
type Tab = typeof tabs[number]["id"];

function displayDate(date: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(date));
}

function fullyMatched(record: ClaimRecord) {
  return record.items.every(item => item.status === "matched");
}

export default function ClaimWorkspace() {
  const [tab, setTab] = useState<Tab>("editor");
  const [data, setData] = useState<SavedShipmentsPage | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [filter, setFilter] = useState<ClaimFilter>("all");
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<ClaimRecord | null>(null);
  const claimEditor = useRef<MeeshoClaimsHandle>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const generation = useRef(0);
  const detailRef = useRef<HTMLHeadingElement>(null);

  async function load(q = appliedQuery, status = filter, page = data?.page ?? 1) {
    const current = ++generation.current;
    setBusy(true);
    setError("");
    try {
      const result = await readShipments(q, status, page);
      if (current === generation.current) setData(result);
    } catch (cause) {
      if (current !== generation.current) return;
      setError(cause instanceof Error ? cause.message : "Could not open saved shipments.");
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  function switchTab(next: Tab, focus = false) {
    setTab(next);
    if (next === "saved") void load();
    window.scrollTo(0, 0);
    if (focus) tabsRef.current?.querySelector<HTMLButtonElement>(`#claim-tab-${next}`)?.focus();
  }

  function tabKeys(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowLeft": next = (index + tabs.length - 1) % tabs.length; break;
      case "ArrowRight": next = (index + 1) % tabs.length; break;
      case "Home": next = 0; break;
      case "End": next = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    switchTab(tabs[next].id, true);
  }

  async function openRecord(awb: string) {
    const current = ++generation.current;
    setBusy(true);
    setError("");
    try {
      const { record } = await openShipment(awb);
      if (current !== generation.current) return;
      setOpened(record);
      window.scrollTo(0, 0);
      window.requestAnimationFrame(() => detailRef.current?.focus());
    } catch (cause) {
      if (current !== generation.current) return;
      setError(cause instanceof Error ? cause.message : "Could not open that shipment.");
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  function startShipmentClaim(awb: string) {
    const result = claimEditor.current?.startShipmentClaim(awb);
    if (result === "cancelled") return;
    if (result !== "opened") {
      setError("The Claim editor is busy. Try again when it finishes.");
      return;
    }
    switchTab("editor");
    window.requestAnimationFrame(() => document.getElementById("claim-awbNumber")?.focus());
  }

  function browseAll() {
    setOpened(null);
    setFilter("all");
    setQuery("");
    setAppliedQuery("");
    setTab("saved");
    window.scrollTo(0, 0);
    void load("", "all", 1);
  }

  return <div>
    <div className="shipment-sticky">
      <div className="shipment-frame">
        <div ref={tabsRef} role="tablist" aria-label="Meesho claim tools" className="shipment-tabs min-w-0">
          {tabs.map(({ id, name, icon: Icon }, index) => <button key={id} id={`claim-tab-${id}`} role="tab" type="button"
            tabIndex={tab === id ? 0 : -1} aria-selected={tab === id} aria-controls={`claim-panel-${id}`}
            onClick={() => switchTab(id)} onKeyDown={event => tabKeys(event, index)}>
            <Icon size={18} aria-hidden="true" /> {name}
          </button>)}
        </div>
        {tab === "saved" && !opened && <form className="shipment-search" onSubmit={event => {
          event.preventDefault();
          const next = query.trim();
          setAppliedQuery(next);
          window.scrollTo(0, 0);
          void load(next, filter, 1);
        }}>
          <div className="min-w-0">
            <label htmlFor="shipment-query" className="shipment-label">Find a shipment</label>
            <div className="flex flex-wrap gap-2">
              <div className="min-w-0 flex-1">
                <input type="search" id="shipment-query" value={query} maxLength={160} placeholder="AWB, SKU, order number or product name"
                  className="shipment-input" onChange={event => setQuery(event.target.value)} />
              </div>
              <button className="shipment-button shipment-primary" type="submit" disabled={busy}><Search size={16} aria-hidden="true" /> Search</button>
            </div>
          </div>
          <div className="min-w-0">
            <label htmlFor="shipment-filter" className="shipment-label">Match status</label>
            <select id="shipment-filter" className="shipment-input" value={filter} onChange={event => {
              const next = event.target.value as ClaimFilter;
              setFilter(next);
              void load(appliedQuery, next, 1);
            }}>
              <option value="all">All statuses</option>
              <option value="matched">Matched</option>
              <option value="review">Needs review</option>
            </select>
          </div>
        </form>}
      </div>
    </div>

    <section role="tabpanel" id="claim-panel-editor" aria-labelledby="claim-tab-editor" hidden={tab !== "editor"}>
      <MeeshoClaims ref={claimEditor} />
    </section>
    <section role="tabpanel" id="claim-panel-upload" aria-labelledby="claim-tab-upload" hidden={tab !== "upload"} className="shipment-frame shipment-content">
      <UploadShipments openSaved={browseAll} />
    </section>
    <section role="tabpanel" id="claim-panel-saved" aria-labelledby="claim-tab-saved" hidden={tab !== "saved"} className="shipment-frame shipment-content">
      {error && <div className="shipment-error" role="alert">
        <p>{error}</p>
        <button className="shipment-button mt-2" type="button" onClick={() => void load()}>Retry loading</button>
      </div>}
      {opened ? <ShipmentDetail key={opened.awb} record={opened} headingRef={detailRef} onClaim={() => startShipmentClaim(opened.awb)}
        goBack={() => { setOpened(null); window.scrollTo(0, 0); void load(); }} /> : <section className="shipment-card">
        <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Saved shipments</h1>
        <p className="mt-2 text-sm text-slate-600" role="status">{busy ? "Loading saved shipments…" : data
          ? `${data.filteredTotal} of ${data.total} shipments` : "Saved shipments unavailable"}</p>
        {!busy && data?.total === 0 && <div className="py-9 text-center text-sm text-slate-600">
          <p>Import shipping labels to save shipments in the shared database.</p>
          <button className="shipment-button mt-3" type="button" onClick={() => switchTab("upload", true)}>Go to Upload</button>
        </div>}
        {!busy && !!data?.total && !data.filteredTotal && <p className="py-9 text-center text-sm text-slate-600">No shipments match your search and filters.</p>}
        {!!data?.shipments.length && <ul className="mt-4 grid gap-2">
          {data.shipments.map(record => {
            const matched = record.items.every(item => item.status === "matched");
            return <li key={record.awb} className="shipment-row">
              <button type="button" className="shipment-open" disabled={busy} onClick={() => void openRecord(record.awb)}
                aria-label={`Open shipment ${record.awb}`}>
                <span className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
                  <span className="block font-semibold text-slate-950">{record.awb}</span>
                  <span className="block text-sm text-slate-700">{record.items[0].name || record.items[0].sku}{record.items.length > 1 ? ` +${record.items.length - 1} more` : ""}</span>
                  <span className="block text-xs text-slate-600">SKU {record.items[0].sku} · {displayDate(record.importedAt)}</span>
                </span>
                <span className={`shipment-badge ${matched ? "shipment-matched" : ""}`}>{matched ? "Matched" : "Needs review"}</span>
                <ChevronRight size={18} className="shrink-0 text-slate-500" aria-hidden="true" />
              </button>
              <button type="button" className="shipment-button shipment-primary" disabled={busy}
                aria-label={`Claim shipment ${record.awb}`} onClick={() => startShipmentClaim(record.awb)}>
                <ClipboardCheck size={16} className="hidden sm:block" aria-hidden="true" /> Claim
              </button>
            </li>;
          })}
        </ul>}
        {data && data.pages > 1 && <nav aria-label="Saved shipment pages" className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="shipment-button" disabled={busy || data.page <= 1}
            onClick={() => { window.scrollTo(0, 0); void load(appliedQuery, filter, data.page - 1); }}>
            <ChevronLeft size={16} aria-hidden="true" /> Previous
          </button>
          <span className="text-sm text-slate-600">Page {data.page} of {data.pages}</span>
          <button type="button" className="shipment-button" disabled={busy || data.page >= data.pages}
            onClick={() => { window.scrollTo(0, 0); void load(appliedQuery, filter, data.page + 1); }}>
            Next <ChevronRight size={16} aria-hidden="true" />
          </button>
        </nav>}
      </section>}
    </section>
  </div>;
}

function ShipmentDetail({ record: initialRecord, goBack, onClaim, headingRef }: {
  record: ClaimRecord; goBack: () => void; onClaim: () => void; headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const [record, setRecord] = useState(initialRecord);
  const [selected, setSelected] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [message, setMessage] = useState("");
  const item = record.items[selected];

  async function retry() {
    setRetrying(true);
    setMessage("");
    try {
      const result = await refreshShipment(record.awb);
      setRecord(result.record);
      setMessage(result.catalogUnavailable ? "The catalog is still unavailable. Try again when it reconnects." : "Catalog matching complete.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The catalog could not be reached.");
    } finally { setRetrying(false); }
  }

  return <section className="shipment-card space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <button type="button" className="shipment-button" onClick={goBack}><ChevronLeft size={16} aria-hidden="true" /> Back to shipments</button>
      <button type="button" className="shipment-button shipment-primary" onClick={onClaim}>
        <ClipboardCheck size={16} aria-hidden="true" /> Claim
      </button>
      {!fullyMatched(record) && <button type="button" className="shipment-button" disabled={retrying}
        onClick={() => void retry()}>{retrying ? "Matching SKUs…" : "Retry SKU matching"}</button>}
    </div>
    {message && <p className="text-sm text-slate-600" role="status">{message}</p>}
    <div>
      <h1 tabIndex={-1} ref={headingRef} className="text-2xl font-bold tracking-tight text-slate-950 [overflow-wrap:anywhere] sm:text-3xl">{record.awb}</h1>
      <p className="mt-2 text-sm text-slate-600 [overflow-wrap:anywhere]">{record.source} · Page {record.page} · Saved {displayDate(record.importedAt)}</p>
    </div>
    {record.items.length > 1 && <label className="block text-sm font-medium text-slate-800">
      Product in this shipment
      <select className="shipment-input mt-1" value={selected} onChange={event => setSelected(Number(event.target.value))}>
        {record.items.map((entry, index) => <option key={index} value={index}>{entry.sku} · {entry.orderNumber} · {matchLabels[entry.status]}</option>)}
      </select>
    </label>}
    <ShipmentProduct item={item} fingerprint={`${record.awb}-${selected}`} />
  </section>;
}
