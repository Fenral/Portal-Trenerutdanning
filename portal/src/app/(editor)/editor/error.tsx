"use client";

import { SegmentError } from "@/components/ui/SegmentError";

export default function SegmentErrorBoundary({
  error,
  retry,
}: Readonly<{ error: Error & { digest?: string }; retry: () => void }>) {
  return (
    <SegmentError
      error={error}
      homeHref="/editor/content"
      homeLabel="Til innholdslista"
      retry={retry}
    />
  );
}
