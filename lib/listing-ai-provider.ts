export type AiProvider = "openai" | "gemini";

export const DEFAULT_LISTING_AI_PROVIDER = "openai" as const;

export function resolveListingAiProvider(value: unknown, configuredDefault?: string): AiProvider {
  if (value === "openai" || value === "gemini") return value;
  return configuredDefault === "gemini" ? "gemini" : DEFAULT_LISTING_AI_PROVIDER;
}
