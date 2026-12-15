const executionErrorDefaults: Record<
  number,
  { code: string; message: string }
> = {
  401: {
    code: "INVALID_API_KEY",
    message: "OpenRouter rejected the API key. Check your AI configuration.",
  },
  402: {
    code: "INSUFFICIENT_CREDITS",
    message: "The OpenRouter account has insufficient credits.",
  },
  404: {
    code: "OFFER_NOT_FOUND",
    message: "The requested offer was not found.",
  },
  429: {
    code: "RATE_LIMITED",
    message: "OpenRouter rate limit reached. Try again shortly.",
  },
};

export function isKeyConfigurationError(code: string | null): boolean {
  return (
    code === "INVALID_API_KEY" ||
    code === "INSUFFICIENT_CREDITS" ||
    code === "MISSING_API_KEY"
  );
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly code: string | null = null,
  ) {
    super(message);
  }
}

export async function readApiError(
  response: Response,
  fallbackMessage: string,
  defaults = executionErrorDefaults[response.status],
): Promise<ApiRequestError> {
  const body: unknown = await response.json().catch(() => null);
  const code =
    body &&
    typeof body === "object" &&
    "code" in body &&
    typeof body.code === "string"
      ? body.code
      : (defaults?.code ?? null);
  const message =
    body &&
    typeof body === "object" &&
    "error" in body &&
    typeof body.error === "string"
      ? body.error.trim()
      : "";
  return new ApiRequestError(
    message || defaults?.message || fallbackMessage,
    code,
  );
}
