import type { AiProvider } from "@/lib/listing-ai-provider";

export default function AiProviderSelect({ provider, onProviderChange, busy }: {
  provider: AiProvider;
  onProviderChange: (provider: AiProvider) => void;
  busy: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-slate-600">
        AI provider
      </span>
      <select
        value={provider}
        disabled={busy}
        onChange={(event) => onProviderChange(event.target.value as AiProvider)}
        className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
      >
        <option value="openai">OpenAI</option>
        <option value="gemini">Google Gemini</option>
      </select>
    </label>
  );
}
