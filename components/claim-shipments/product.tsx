"use client";

import Image from "next/image";
import { useState } from "react";
import type { ClaimItem } from "@/lib/claim-shipments/types";

export const matchLabels = {
  matched: "Matched", pending: "Awaiting catalog", unmatched: "SKU not found", ambiguous: "Multiple SKU matches",
};

export function fieldText(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map(fieldText).filter(Boolean).join(", ");
  if (value && typeof value === "object" && "model" in value) return fieldText(value.model);
  return "";
}

export function productName(item: ClaimItem) {
  const fields = item.product?.fields;
  return fieldText(fields?.productName) || fieldText(fields?.name) || item.product?.sku || item.sku;
}

const fieldLabels: Record<string, string> = {
  mrp: "MRP", gst: "GST", hsn: "HSN", styleId: "Style ID", groupId: "Group ID",
};
const fieldLabel = (key: string) => fieldLabels[key] ?? key.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/^./, character => character.toUpperCase());

function ProductGallery({ fields, name }: { fields: Record<string, unknown>; name: string }) {
  const [selected, setSelected] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const images = [...new Set([fields.image1, fields.image2, fields.image3, fields.image4, ...(Array.isArray(fields.images) ? fields.images : [])].flatMap(value => {
    if (typeof value !== "string") return [];
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password ? [url.href] : [];
    } catch { return []; }
  }))];
  const image = images[selected];
  return <div className="min-w-0 space-y-3">
    <div className="grid aspect-square place-items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
      {!image ? "No listing photos saved" : failed.includes(image) ? "Photo unavailable" :
        <Image unoptimized src={image} width={560} height={560} className="h-full w-full object-contain" alt={`${name}, photo ${selected + 1}`}
          onError={() => setFailed(previous => [...previous, image])} />}
    </div>
    {images.length > 1 && <div className="flex flex-wrap gap-2" aria-label="Listing photos">
      {images.map((src, index) => <button type="button" key={src} onClick={() => setSelected(index)} aria-pressed={selected === index}
        aria-label={`Show photo ${index + 1}`} className="grid size-12 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-white aria-pressed:border-violet-600">
        {failed.includes(src) ? index + 1 : <Image unoptimized src={src} width={46} height={46} alt="" className="h-full w-full object-contain"
          onError={() => setFailed(previous => [...previous, src])} />}
      </button>)}
    </div>}
  </div>;
}

export default function ShipmentProduct({ item, fingerprint }: { item: ClaimItem; fingerprint: string }) {
  const name = productName(item);
  const fields = item.product?.fields ?? {};
  const description = fieldText(fields.description);
  const details = Object.entries(fields)
    .filter(([key]) => !/^(?:image[1-4]|images|productName|name|description|sku|parentId|designId|createdAt|updatedAt)$/.test(key))
    .map(([key, value]) => [key, fieldText(value)]).filter(([, value]) => value !== "");
  return <article className="shipment-product">
    <header>
      <h2 className="text-lg font-semibold text-slate-950 [overflow-wrap:anywhere]">{name}</h2>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600 [overflow-wrap:anywhere]">
        <span>SKU <strong className="text-slate-900">{item.product?.sku ?? item.sku}</strong></span>
        <span>Order {item.orderNumber}</span>
        {item.quantity !== null && <span>Label quantity {item.quantity}</span>}
      </p>
    </header>
    {item.product ? <div className="mt-5 grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      <ProductGallery key={fingerprint} fields={fields} name={name} />
      <div className="min-w-0 space-y-4">
        {description && <p className="text-sm leading-6 text-slate-700 [overflow-wrap:anywhere]">{description}</p>}
        <dl className="grid gap-2 sm:grid-cols-2">
          {details.map(([key, value]) => <div className="min-w-0 rounded-lg bg-slate-50 p-3 text-sm [overflow-wrap:anywhere]" key={key}>
            <dt className="text-xs font-medium text-slate-600">{fieldLabel(key)}</dt>
            <dd className="mt-0.5 text-slate-950">{value}</dd>
          </div>)}
        </dl>
      </div>
    </div> : <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{matchLabels[item.status]}</p>}
  </article>;
}
