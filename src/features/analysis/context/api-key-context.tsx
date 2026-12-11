"use client";

import {
  createContext,
  type JSX,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

export type ApiKeyContextValue = {
  apiKey: string;
  hasApiKey: boolean;
  setApiKey: (nextKey: string) => void;
  clearApiKey: () => void;
};

const ApiKeyContext = createContext<ApiKeyContextValue | null>(null);

/** Holds the OpenRouter API key exclusively in React Context memory. */
export function ApiKeyProvider({
  children,
}: {
  children: ReactNode;
}): JSX.Element {
  const [apiKey, setKey] = useState("");
  const setApiKey = useCallback((nextKey: string) => {
    setKey(nextKey.trim());
  }, []);
  const clearApiKey = useCallback(() => setKey(""), []);
  const value = useMemo(
    () => ({ apiKey, hasApiKey: apiKey.length > 0, setApiKey, clearApiKey }),
    [apiKey, setApiKey, clearApiKey],
  );

  return (
    <ApiKeyContext.Provider value={value}>{children}</ApiKeyContext.Provider>
  );
}

/** Reads the current session's key and update actions from the provider. */
export function useApiKey(): ApiKeyContextValue {
  const context = useContext(ApiKeyContext);
  if (context === null) {
    throw new Error("useApiKey must be used within an ApiKeyProvider.");
  }
  return context;
}
