"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

export function Lightbox({
  src,
  alt,
  caption,
  onClose,
}: {
  src: string;
  alt: string;
  caption?: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={caption ?? alt}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-10"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-[#0b1326]/85" aria-hidden />
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup pratinjau"
        className="absolute right-4 top-4 z-10 grid size-10 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <X className="size-5" aria-hidden />
      </button>
      <figure
        className="relative z-10 flex max-h-full max-w-full flex-col items-center gap-3"
        onClick={(event) => event.stopPropagation()}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          className="max-h-[78vh] w-auto max-w-full rounded-xl border border-white/15 bg-white object-contain shadow-2xl"
        />
        {caption && (
          <figcaption className="max-w-md text-center text-[13px] leading-snug text-white/80">
            {caption}
          </figcaption>
        )}
      </figure>
    </div>
  );
}
