"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export function CompanyAvatar({
  company,
  url,
}: {
  company: string;
  url: string | null;
}) {
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const initials = company
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

  return (
    <span
      aria-hidden="true"
      className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg border bg-muted text-xs font-semibold text-muted-foreground"
    >
      {initials || "?"}
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- Scraped logo domains vary by offer.
        <img
          ref={(img) => {
            if (img?.complete && img.naturalWidth > 0) setLoadedUrl(url);
          }}
          src={url}
          alt=""
          loading="lazy"
          className={cn(
            "absolute inset-0 size-full bg-white object-contain",
            loadedUrl !== url && "opacity-0",
          )}
          onLoad={() => setLoadedUrl(url)}
          onError={() => setLoadedUrl(null)}
        />
      )}
    </span>
  );
}
