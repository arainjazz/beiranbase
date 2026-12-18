import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";

export type Gallery = {
  photos: { src: string; alt: string; caption: string }[];
  index: number;
};

export function PhotoViewer({ gallery, onClose }: { gallery: Gallery; onClose: () => void }) {
  const [index, setIndex] = useState(gallery.index);
  const count = gallery.photos.length;
  const current = gallery.photos[index];
  const step = (amount: number) => setIndex((i) => (i + amount + count) % count);
  return (
    <Dialog
      defaultOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="max-h-[96dvh] max-w-[min(96vw,1520px)] grid-cols-1 gap-3 overflow-y-auto border-0 bg-[#0b1e19] px-4 pt-13 pb-5 text-white shadow-none sm:px-8"
        aria-describedby={undefined}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") step(-1);
          if (e.key === "ArrowRight") step(1);
        }}
      >
        <DialogTitle className="sr-only">北然实拍相册</DialogTitle>
        <img
          className="mx-auto h-[min(64dvh,calc(100dvh-186px),820px)] w-full object-contain"
          src={current.src}
          alt={current.alt}
        />
        <div className="flex items-center justify-center gap-3 sm:gap-6">
          {count > 1 && (
            <button
              type="button"
              aria-label="上一张照片"
              className="shrink-0 cursor-pointer rounded-full border border-white/50 p-2.5"
              onClick={() => step(-1)}
            >
              <ArrowLeft size={20} />
            </button>
          )}
          <div aria-live="polite" className="min-w-0 text-center text-sm sm:text-base">
            <p key={index} className="max-h-[16dvh] overflow-y-auto [overflow-wrap:anywhere]">
              {current.caption || current.alt}
            </p>
            <p className="mt-1 font-serif text-sm text-white/70">
              {index + 1} / {count}
            </p>
          </div>
          {count > 1 && (
            <button
              type="button"
              aria-label="下一张照片"
              className="shrink-0 cursor-pointer rounded-full border border-white/50 p-2.5"
              onClick={() => step(1)}
            >
              <ArrowRight size={20} />
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
