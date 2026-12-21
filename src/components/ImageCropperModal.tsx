import React, { useEffect, useRef, useState } from 'react';
import { Check, Crop, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { AppModal } from './AppModal';

interface ImageCropperModalProps {
  open: boolean;
  imageSrc: string;
  mode: 'ktp' | 'wajah' | 'landing';
  onClose: () => void;
  onCropComplete: (croppedDataUrl: string) => void;
}

export const ImageCropperModal: React.FC<ImageCropperModalProps> = ({
  open,
  imageSrc,
  mode,
  onClose,
  onCropComplete,
}) => {
  // KTP = Landscape 8:5 (1280x800), Landing = Landscape 16:10 (1440x900), Wajah = Portrait 3:4 (900x1200)
  const isKtp = mode === 'ktp';
  const isLanding = mode === 'landing';
  const frameW = isLanding ? 400 : isKtp ? 360 : 270;
  const frameH = isLanding ? 250 : isKtp ? 225 : 360;
  const exportW = isLanding ? 1440 : isKtp ? 1280 : 900;
  const exportH = isLanding ? 900 : isKtp ? 800 : 1200;

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [naturalSize, setNaturalSize] = useState({ w: 1, h: 1 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });

  useEffect(() => {
    if (!open || !imageSrc) return;
    setImgLoaded(false);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, [open, imageSrc, mode]);

  const baseScale = Math.max(frameW / naturalSize.w, frameH / naturalSize.h);
  const effectiveScale = baseScale * zoom;

  const clampOffset = (nx: number, ny: number, z: number) => {
    const scale = baseScale * z;
    const dispW = naturalSize.w * scale;
    const dispH = naturalSize.h * scale;
    const maxX = Math.max(0, (dispW - frameW) / 2);
    const maxY = Math.max(0, (dispH - frameH) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  };

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.max(1, Math.min(3.5, nextZoom));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imgLoaded) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(clampOffset(dragStartRef.current.ox + dx, dragStartRef.current.oy + dy, zoom));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
  };

  const handleApplyCrop = () => {
    const img = imgRef.current;
    if (!img || !imgLoaded) return;

    const canvas = document.createElement('canvas');
    canvas.width = exportW;
    canvas.height = exportH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, exportW, exportH);

    // Hitung koordinat source crop berdasarkan posisi gambar terhadap frame
    const dispW = naturalSize.w * effectiveScale;
    const dispH = naturalSize.h * effectiveScale;
    const imgLeft = frameW / 2 - dispW / 2 + offset.x;
    const imgTop = frameH / 2 - dispH / 2 + offset.y;

    const srcX = Math.max(0, -imgLeft / effectiveScale);
    const srcY = Math.max(0, -imgTop / effectiveScale);
    const srcW = Math.min(naturalSize.w - srcX, frameW / effectiveScale);
    const srcH = Math.min(naturalSize.h - srcY, frameH / effectiveScale);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, exportW, exportH);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    onCropComplete(dataUrl);
  };

  return (
    <AppModal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      title={
        isLanding
          ? 'Sesuaikan Bingkai Foto Landing Page (16:10)'
          : isKtp
            ? 'Sesuaikan Bingkai Foto KTP (8:5)'
            : 'Sesuaikan Bingkai Foto Wajah (3:4)'
      }
      subtitle="Geser foto dan atur zoom agar seluruh bagian penting masuk rapi di dalam bingkai."
      headerLeft={
        <div
          className="h-9 w-9 rounded-xl flex items-center justify-center"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
        >
          <Crop className="h-4 w-4" />
        </div>
      }
      footer={
        <>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
          <div className="flex-1" />
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!imgLoaded}
            onClick={handleApplyCrop}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Terapkan Foto</span>
          </button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4">
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative overflow-hidden rounded-xl border-2 select-none touch-none bg-slate-900"
          style={{
            width: `${frameW}px`,
            maxWidth: '100%',
            aspectRatio: isLanding ? '16 / 10' : isKtp ? '8 / 5' : '3 / 4',
            borderColor: 'var(--accent-primary)',
            cursor: dragging ? 'grabbing' : 'grab',
          }}
        >
          {imageSrc && (
            <img
              ref={imgRef}
              src={imageSrc}
              alt="Crop preview"
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                setNaturalSize({
                  w: el.naturalWidth || 1,
                  h: el.naturalHeight || 1,
                });
                setImgLoaded(true);
              }}
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: `${naturalSize.w * effectiveScale}px`,
                height: `${naturalSize.h * effectiveScale}px`,
                maxWidth: 'none',
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                userSelect: 'none',
                pointerEvents: 'none',
              }}
            />
          )}

          {/* Grid Guide Overlay */}
          <div className="pointer-events-none absolute inset-0 border border-white/40">
            <div className="absolute inset-y-0 left-1/3 border-l border-white/25" />
            <div className="absolute inset-y-0 left-2/3 border-l border-white/25" />
            <div className="absolute inset-x-0 top-1/3 border-t border-white/25" />
            <div className="absolute inset-x-0 top-2/3 border-t border-white/25" />
          </div>
        </div>

        {/* Zoom Slider Controls */}
        <div className="w-full max-w-sm flex items-center gap-3">
          <button
            type="button"
            onClick={() => handleZoomChange(zoom - 0.15)}
            className="p-2 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            aria-label="Perkecil"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <input
            type="range"
            min={1}
            max={3.5}
            step={0.05}
            value={zoom}
            onChange={(e) => handleZoomChange(Number(e.target.value))}
            className="flex-1 accent-teal-700 cursor-pointer"
          />
          <button
            type="button"
            onClick={() => handleZoomChange(zoom + 0.15)}
            className="p-2 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            aria-label="Perbesar"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <span
            className="text-xs font-mono-code font-semibold w-11 text-right tabular-nums"
            style={{ color: 'var(--text-secondary)' }}
          >
            {Math.round(zoom * 100)}%
          </span>
        </div>

        <p className="text-[11px] text-center" style={{ color: 'var(--text-muted)' }}>
          Hasil otomatis diekspor beresolusi tinggi ({exportW}×{exportH} px, JPEG 90%).
        </p>
      </div>
    </AppModal>
  );
};
