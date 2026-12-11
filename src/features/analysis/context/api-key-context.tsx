"use client";

import type * as React from "react";

export type ApiKeyContextValue = {
  apiKey: string;
  hasApiKey: boolean;
  setApiKey: (nextKey: string) => void;
  clearApiKey: () => void;
};

/** Holds the OpenRouter API key exclusively in React Context memory. */
export function ApiKeyProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  void children;
  throw new Error("Not implemented");
}

/** Reads the current session's key and update actions from the provider. */
export function useApiKey(): ApiKeyContextValue {
  throw new Error("Not implemented");
}
