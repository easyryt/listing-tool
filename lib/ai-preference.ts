"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_LISTING_AI_PROVIDER, type AiProvider } from "./listing-ai-provider";

const preferenceKey = "listing-tool-ai-provider";
const preferenceEvent = "listing-ai-provider-change";
let fallback: AiProvider = DEFAULT_LISTING_AI_PROVIDER;

function savedProvider(): AiProvider {
  try {
    const saved = window.localStorage.getItem(preferenceKey);
    return saved === "gemini" || saved === "openai" ? saved : fallback;
  } catch {
    return fallback;
  }
}

function subscribe(listener: () => void) {
  window.addEventListener(preferenceEvent, listener);
  const storageChange = (event: StorageEvent) => {
    if (event.key === preferenceKey || event.key === null) listener();
  };
  window.addEventListener("storage", storageChange);
  return () => {
    window.removeEventListener(preferenceEvent, listener);
    window.removeEventListener("storage", storageChange);
  };
}

function changeProvider(provider: AiProvider) {
  fallback = provider;
  try { window.localStorage.setItem(preferenceKey, provider); } catch {}
  window.dispatchEvent(new Event(preferenceEvent));
}

export function useListingAiProvider() {
  return [useSyncExternalStore(subscribe, savedProvider, () => DEFAULT_LISTING_AI_PROVIDER), changeProvider] as const;
}
