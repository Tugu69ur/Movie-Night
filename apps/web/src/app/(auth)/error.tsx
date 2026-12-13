"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function AuthError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-col gap-4 text-center">
      <h1 className="font-display text-title font-semibold text-balance">
        Нэвтрэх боломжгүй байна.
      </h1>
      <p className="text-sm leading-relaxed text-ink-muted">
        Бүртгэлийн үйлчилгээ хариу өгөхгүй байна. Бүртгэлгүйгээр кино үзэх боломжтой.
      </p>
      <Button variant="accent" onClick={reset}>
        Дахин оролдох
      </Button>
    </div>
  );
}
