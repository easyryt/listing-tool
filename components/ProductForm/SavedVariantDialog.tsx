"use client";

import { useRef, useState, type FormEvent } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";
import GeneralProductDialog from "../GeneralProductDialog";
import { useListingAiProvider } from "@/lib/ai-preference";
import { getVariantPrice } from "@/lib/pricing";
import { productTitleKey } from "@/lib/product-title-validation";
import type { Product } from "./ProductCard";

type Parent = Product & { updatedAt?: string };
type PendingTitle = { title: string; sku?: string };
type VariantRun = { total: number; saved: number; pending: PendingTitle[]; parentUpdatedAt?: string | null };
const titleBatchSize = 10;
const recentTitleCount = 32;
const fieldClass = "mt-1.5 block h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-200";

function nextNumbers(family: readonly Product[]) {
  let version = 1;
  let group = 0;
  for (const row of family) {
    const skuVersion = row.sku?.match(/[.-]V(\d+)$/i)?.[1];
    for (const value of [row.variantNumber, String(row.version ?? "").replace(/^V/i, ""), skuVersion]) {
      const number = Number(value);
      if (Number.isSafeInteger(number)) version = Math.max(version, number);
    }
    const groupNumber = Number(row.groupId?.match(/^Group\s+(\d+)$/i)?.[1]);
    if (Number.isSafeInteger(groupNumber)) group = Math.max(group, groupNumber);
  }
  return { version: version + 1, group: group + 1 };
}

function variantSku(parentSku: string, version: number) {
  const suffix = /([.-]V)\d+$/i;
  return (suffix.test(parentSku) ? parentSku.replace(suffix, (_, marker: string) => `${marker}${version}`) : `${parentSku}.V${version}`).toUpperCase();
}

export default function SavedVariantDialog({ title, loadParent, createVariant, onVariantsSaved, onComplete, onClose }: {
  title: string;
  loadParent: () => Promise<{ product: Parent; variants: Product[] }>;
  createVariant: (draft: Omit<Product, "id">) => Promise<Product>;
  onVariantsSaved: (variants: Product[]) => void;
  onComplete: (count: number) => void;
  onClose: () => void;
}) {
  const [quantity, setQuantity] = useState("1");
  const [provider, setProvider] = useListingAiProvider();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [run, setRun] = useState<VariantRun | null>(null);
  const [pausing, setPausing] = useState(false);
  const pauseRequested = useRef(false);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status) return;
    const total = run?.total ?? Number(quantity);
    if (!Number.isSafeInteger(total) || total < 1) {
      setError("Enter a positive whole number of variants.");
      return;
    }

    pauseRequested.current = false;
    setError("");
    let current: VariantRun = run ?? { total, saved: 0, pending: [] };
    setRun(current);
    setStatus("Loading the saved product…");
    const confirmed: Product[] = [];
    try {
      const { product: parent, variants } = await loadParent();
      if (!parent?.id || parent.parentId || !parent.sku) throw new Error("Select a saved parent product.");
      current = { ...current, parentUpdatedAt: current.parentUpdatedAt === undefined ? parent.updatedAt ?? null : current.parentUpdatedAt };
      setRun(current);
      const { id: parentId, ...template } = parent;
      const used = new Set([parent, ...variants].map(row => productTitleKey(row.productName)));
      const bySku = new Map(variants.map(row => [row.sku?.toUpperCase(), row]));
      let recent = variants.slice(-recentTitleCount).map(row => row.productName);
      const numbers = nextNumbers([parent, ...variants]);
      let emptyResponses = 0;

      while (current.saved < total && (!pauseRequested.current || current.pending.length > 0)) {
        if (!current.pending.length) {
          if ((parent.updatedAt ?? null) !== current.parentUpdatedAt) throw new Error("This parent changed. Start a new run for the remaining variants to use its latest details.");
          const count = Math.min(titleBatchSize, total - current.saved);
          setStatus(`Generating ${count} ${count === 1 ? "title" : "titles"}…`);
          const response = await fetch("/api/ai/variant-titles", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              parentTitle: parent.productName,
              category: parent.category?.trim() || "Mobile Cases & Covers",
              model: parent.models?.[0]?.model?.trim() || "",
              theme: parent.theme?.trim() || "No Theme",
              productType: parent.type?.trim() || "Mobile Cover",
              provider, count, usedTitles: recent,
            }),
          });
          const data = await response.json().catch(() => null);
          if (!response.ok) throw new Error(data?.error || "Could not generate variant titles.");
          if (!Array.isArray(data?.titles) || data.titles.length !== count ||
              data.titles.some((item: unknown) => typeof item !== "string" || !item.trim())) {
            throw new Error("AI did not return the requested titles. Resume or choose another AI model.");
          }
          const pending: PendingTitle[] = [];
          const seen = new Set<string>();
          for (const title of data.titles as string[]) {
            const key = productTitleKey(title);
            if (key && !used.has(key) && !seen.has(key)) {
              seen.add(key);
              pending.push({ title });
            }
          }
          recent = [...new Set([...recent, ...data.titles])].slice(-recentTitleCount);
          if (!pending.length) {
            if (++emptyResponses === 3) throw new Error("AI repeated existing titles. Resume or choose another AI model.");
            continue;
          }
          emptyResponses = 0;
          current = { ...current, pending };
          setRun(current);
        }

        const [next, ...remaining] = current.pending;
        const key = productTitleKey(next.title);
        const previous = next.sku ? bySku.get(next.sku) : undefined;
        // A lost response can leave the record in the catalog. Match its SKU and title before retrying.
        let saved = previous && previous.parentId === parentId && productTitleKey(previous.productName) === key ? previous : undefined;
        if (!saved) {
          if ((parent.updatedAt ?? null) !== current.parentUpdatedAt) throw new Error("This parent changed. Start a new run for the remaining variants to use its latest details.");
          if (used.has(key)) {
            current = { ...current, pending: remaining };
            setRun(current);
            continue;
          }
          const version = numbers.version;
          const sku = variantSku(parent.sku, version);
          const draft: Omit<Product, "id"> = {
            ...template, parentId, productName: next.title, sku, styleId: sku,
            variantNumber: version, variantType: "standard", version: String(version),
            groupId: "Group " + String(numbers.group).padStart(2, "0"),
            price: getVariantPrice(Number(parent.price), version),
          };
          current = { ...current, pending: [{ title: next.title, sku }, ...remaining] };
          setRun(current);
          setStatus(`Saving variant ${current.saved + 1} of ${total}…`);
          saved = await createVariant(draft);
          if (!saved?.id || saved.parentId !== parentId || saved.sku !== sku || productTitleKey(saved.productName) !== key) {
            throw new Error("The catalog did not confirm this variant. Retry to check whether it was saved.");
          }
          numbers.version++;
          numbers.group++;
        }
        used.add(key);
        bySku.set(saved.sku, saved);
        confirmed.push(saved);
        if (!remaining.length) onVariantsSaved(confirmed.splice(0));
        current = { ...current, saved: current.saved + 1, pending: remaining };
        setRun(current);
      }
      if (current.saved === total) onComplete(total);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create variants.");
    } finally {
      if (confirmed.length) onVariantsSaved(confirmed);
      setStatus("");
      setPausing(false);
    }
  }

  return (
    <GeneralProductDialog title="Add variants with AI" description={title} onClose={() => { if (!status) onClose(); }}>
      <form onSubmit={create} className="mx-auto max-w-xl space-y-4">
        <p className="text-sm leading-6 text-slate-600">New variants use the parent’s listing details, photos and stock. Large runs use several AI requests and save each variant as it’s created.</p>
        <fieldset disabled={!!status} className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">Number of new variants
            <input className={fieldClass} type="number" min={1} step={1} required disabled={!!run} value={quantity} onChange={event => setQuantity(event.target.value)} />
          </label>
          <label className="text-sm font-semibold">AI model
            <select className={fieldClass} value={provider} onChange={event => setProvider(event.target.value === "gemini" ? "gemini" : "openai")}>
              <option value="openai">OpenAI</option>
              <option value="gemini">Google Gemini</option>
            </select>
          </label>
        </fieldset>
        {run && <div>
          <p className="text-sm font-semibold">{run.saved.toLocaleString()} of {run.total.toLocaleString()} variants saved</p>
          <progress aria-label="Variants saved" className="mt-1.5 block h-2 w-full accent-violet-600" value={run.saved} max={run.total} />
        </div>}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        {status && <p role="status" className="flex items-center gap-2 text-sm text-slate-600"><LoaderCircle size={16} className="animate-spin" />{status}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={!!status} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50">
            <Sparkles size={15} aria-hidden="true" />{run?.pending.length ? "Retry saving variants" : run ? "Resume creating variants" : "Create variants"}
          </button>
          {status && <button type="button" disabled={pausing} className="text-sm font-semibold text-violet-700 hover:underline disabled:opacity-50" onClick={() => { pauseRequested.current = true; setPausing(true); }}>{pausing ? "Pausing…" : "Pause after this batch"}</button>}
        </div>
      </form>
    </GeneralProductDialog>
  );
}
