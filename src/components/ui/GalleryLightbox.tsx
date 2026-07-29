import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import gsap from "gsap";
import type { GalleryPhoto } from "../../data/photos";
import MagneticButton from "./MagneticButton";

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const ZOOM_STEP = 0.35;
const SWIPE_THRESHOLD = 56;

interface GalleryLightboxProps {
  photos: GalleryPhoto[];
  index: number;
  onClose: () => void;
  onChange: (index: number) => void;
}

interface Point {
  x: number;
  y: number;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function distance(a: Point, b: Point) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export default function GalleryLightbox({
  photos,
  index,
  onClose,
  onChange,
}: GalleryLightboxProps) {
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imageWrapRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const [interacting, setInteracting] = useState(false);
  const [mounted, setMounted] = useState(false);

  const scaleRef = useRef(1);
  const offsetRef = useRef<Point>({ x: 0, y: 0 });
  const pointersRef = useRef(new Map<number, Point>());
  const pinchRef = useRef<{
    startDistance: number;
    startScale: number;
    startMid: Point;
    startOffset: Point;
  } | null>(null);
  const panRef = useRef<{
    start: Point;
    origin: Point;
    moved: boolean;
  } | null>(null);
  const swipeRef = useRef<{ startX: number; startY: number } | null>(null);
  const lastTapRef = useRef({ time: 0, x: 0, y: 0 });

  const photo = photos[index];
  const isVideo = photo?.mediaType === "video" && Boolean(photo.srcVideo);
  const canPrev = index > 0;
  const canNext = index < photos.length - 1;
  const zoomed = scale > 1.01;

  const syncScale = useCallback((next: number) => {
    const value = clamp(next, MIN_SCALE, MAX_SCALE);
    scaleRef.current = value;
    setScale(value);
    return value;
  }, []);

  const syncOffset = useCallback((next: Point) => {
    offsetRef.current = next;
    setOffset(next);
  }, []);

  const resetZoom = useCallback(() => {
    syncScale(1);
    syncOffset({ x: 0, y: 0 });
  }, [syncOffset, syncScale]);

  const goPrev = useCallback(() => {
    if (!canPrev) return;
    resetZoom();
    onChange(index - 1);
  }, [canPrev, index, onChange, resetZoom]);

  const goNext = useCallback(() => {
    if (!canNext) return;
    resetZoom();
    onChange(index + 1);
  }, [canNext, index, onChange, resetZoom]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;

    window.dispatchEvent(new CustomEvent("andrea:scroll-lock"));
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const root = rootRef.current;
    const imageWrap = imageWrapRef.current;
    if (!root || !imageWrap) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ctx = gsap.context(() => {
      if (reduce) {
        gsap.set(root, { opacity: 1 });
        gsap.set(imageWrap, { opacity: 1, filter: "blur(0px)", scale: 1 });
        return;
      }

      gsap.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "power2.out" });
      gsap.fromTo(
        imageWrap,
        { opacity: 0, filter: "blur(10px)", scale: 0.97 },
        {
          opacity: 1,
          filter: "blur(0px)",
          scale: 1,
          duration: 0.7,
          ease: "power3.out",
          delay: 0.05,
        },
      );
    }, root);

    closeRef.current?.focus();

    return () => {
      ctx.revert();
      document.body.style.overflow = previousOverflow;
      window.dispatchEvent(new CustomEvent("andrea:scroll-unlock"));
    };
  }, [mounted]);

  useEffect(() => {
    if (!mounted) return;
    const stage = stageRef.current;
    if (!stage || isVideo) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const direction = event.deltaY > 0 ? -1 : 1;
      const next = syncScale(scaleRef.current + direction * ZOOM_STEP * 0.6);
      if (next <= 1) syncOffset({ x: 0, y: 0 });
    };

    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [mounted, isVideo, syncOffset, syncScale]);

  useEffect(() => {
    resetZoom();
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.currentTime = 0;
  }, [index, resetZoom]);

  useEffect(() => {
    if (!mounted) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      } else if (event.key === " " && isVideo) {
        event.preventDefault();
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) void video.play();
        else video.pause();
      } else if (!isVideo && (event.key === "+" || event.key === "=")) {
        event.preventDefault();
        syncScale(scaleRef.current + ZOOM_STEP);
      } else if (!isVideo && (event.key === "-" || event.key === "_")) {
        event.preventDefault();
        const next = syncScale(scaleRef.current - ZOOM_STEP);
        if (next <= 1) syncOffset({ x: 0, y: 0 });
      } else if (!isVideo && event.key === "0") {
        event.preventDefault();
        resetZoom();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mounted, goPrev, goNext, onClose, resetZoom, syncOffset, syncScale, isVideo]);

  const skipIndexAnim = useRef(true);
  useEffect(() => {
    if (!mounted) return;
    if (skipIndexAnim.current) {
      skipIndexAnim.current = false;
      return;
    }

    const imageWrap = imageWrapRef.current;
    if (!imageWrap) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    gsap.fromTo(
      imageWrap,
      { opacity: 0.35, filter: "blur(8px)" },
      { opacity: 1, filter: "blur(0px)", duration: 0.45, ease: "power2.out" },
    );
  }, [index, mounted]);

  const beginPinch = () => {
    const points = [...pointersRef.current.values()];
    if (points.length < 2) return;
    const [a, b] = points;
    pinchRef.current = {
      startDistance: Math.max(distance(a, b), 1),
      startScale: scaleRef.current,
      startMid: midpoint(a, b),
      startOffset: { ...offsetRef.current },
    };
    panRef.current = null;
    swipeRef.current = null;
    setInteracting(true);
  };

  const applyPinch = () => {
    const pinch = pinchRef.current;
    const points = [...pointersRef.current.values()];
    if (!pinch || points.length < 2) return;

    const [a, b] = points;
    const nextScale = syncScale(pinch.startScale * (distance(a, b) / pinch.startDistance));
    const mid = midpoint(a, b);

    if (nextScale <= 1) {
      syncOffset({ x: 0, y: 0 });
      return;
    }

    syncOffset({
      x: pinch.startOffset.x + (mid.x - pinch.startMid.x),
      y: pinch.startOffset.y + (mid.y - pinch.startMid.y),
    });
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (isVideo) {
      // En video solo gestos de swipe (un dedo)
      event.currentTarget.setPointerCapture(event.pointerId);
      pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointersRef.current.size === 1) {
        swipeRef.current = { startX: event.clientX, startY: event.clientY };
      }
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointersRef.current.size === 2) {
      beginPinch();
      return;
    }

    if (pointersRef.current.size === 1) {
      if (scaleRef.current > 1.01) {
        panRef.current = {
          start: { x: event.clientX, y: event.clientY },
          origin: { ...offsetRef.current },
          moved: false,
        };
        setInteracting(true);
      } else {
        swipeRef.current = { startX: event.clientX, startY: event.clientY };
      }
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointersRef.current.size >= 2 && pinchRef.current) {
      applyPinch();
      return;
    }

    if (panRef.current && scaleRef.current > 1.01) {
      const dx = event.clientX - panRef.current.start.x;
      const dy = event.clientY - panRef.current.start.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) panRef.current.moved = true;
      syncOffset({
        x: panRef.current.origin.x + dx,
        y: panRef.current.origin.y + dy,
      });
    }
  };

  const endPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const hadPinch = Boolean(pinchRef.current);
    const wasPanning = Boolean(panRef.current?.moved);
    const swipe = swipeRef.current;

    pointersRef.current.delete(event.pointerId);

    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* already released */
    }

    if (pointersRef.current.size >= 2) {
      beginPinch();
      return;
    }

    if (pointersRef.current.size === 1) {
      pinchRef.current = null;
      const [remaining] = pointersRef.current.values();
      if (scaleRef.current > 1.01 && remaining) {
        panRef.current = {
          start: remaining,
          origin: { ...offsetRef.current },
          moved: false,
        };
        setInteracting(true);
      } else {
        panRef.current = null;
        setInteracting(false);
      }
      return;
    }

    // Último pointer levantado
    pinchRef.current = null;
    setInteracting(false);

    if (!hadPinch && !wasPanning && swipe && scaleRef.current <= 1.01) {
      const dx = event.clientX - swipe.startX;
      const dy = event.clientY - swipe.startY;
      if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if (dx < 0) goNext();
        else goPrev();
        swipeRef.current = null;
        panRef.current = null;
        return;
      }
    }

    // Double-tap to zoom (móvil) — solo imágenes
    if (!isVideo) {
      if (!hadPinch && !wasPanning && scaleRef.current <= 1.01) {
        const now = performance.now();
        const prev = lastTapRef.current;
        const nearby = Math.hypot(event.clientX - prev.x, event.clientY - prev.y) < 28;
        if (now - prev.time < 280 && nearby) {
          syncScale(2.2);
          lastTapRef.current = { time: 0, x: 0, y: 0 };
        } else {
          lastTapRef.current = { time: now, x: event.clientX, y: event.clientY };
        }
      } else if (!hadPinch && !wasPanning && scaleRef.current > 1.01) {
        const now = performance.now();
        const prev = lastTapRef.current;
        const nearby = Math.hypot(event.clientX - prev.x, event.clientY - prev.y) < 28;
        if (now - prev.time < 280 && nearby) {
          resetZoom();
          lastTapRef.current = { time: 0, x: 0, y: 0 };
        } else {
          lastTapRef.current = { time: now, x: event.clientX, y: event.clientY };
        }
      }
    }

    swipeRef.current = null;
    panRef.current = null;
  };

  const handleBackdropClick = () => {
    if (panRef.current?.moved) return;
    onClose();
  };

  if (!mounted || !photo) return null;

  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[100] flex flex-col bg-charcoal/92 text-off-white backdrop-blur-md pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      style={{ opacity: 0 }}
    >
      <header className="relative z-20 flex items-center justify-between gap-4 px-5 py-4 md:px-10 md:py-5">
        <div className="min-w-0">
          <p
            id={titleId}
            className="truncate font-serif text-base tracking-tight text-off-white md:text-xl"
          >
            {photo.alt}
          </p>
          <p className="mt-1 font-sans text-[10px] uppercase tracking-[0.16em] text-off-white/45 md:text-[11px]">
            {photo.meta}
            <span className="mx-2 text-sand/50">·</span>
            {index + 1} / {photos.length}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-4 md:gap-6">
          {!isVideo && (
            <MagneticButton
              className="!text-off-white/55 hover:!text-off-white"
              onClick={() => (zoomed ? resetZoom() : syncScale(2.2))}
              aria-label={zoomed ? "Restablecer zoom" : "Ampliar imagen"}
            >
              {zoomed ? "1×" : "Zoom"}
            </MagneticButton>
          )}
          <MagneticButton
            ref={closeRef}
            className="!text-off-white/70 hover:!text-off-white"
            onClick={onClose}
            aria-label="Cerrar visor"
          >
            Cerrar
          </MagneticButton>
        </div>
      </header>

      <div
        ref={stageRef}
        className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-3 pb-4 md:px-10 md:pb-6"
        onClick={handleBackdropClick}
      >
        <div
          ref={imageWrapRef}
          className={`relative max-h-full max-w-full select-none ${
            isVideo
              ? "touch-auto"
              : `touch-none ${zoomed ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"}`
          }`}
          style={
            isVideo
              ? undefined
              : {
                  transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
                  transition: interacting
                    ? "none"
                    : "transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)",
                  willChange: "transform",
                }
          }
          onClick={(event) => event.stopPropagation()}
          onPointerDown={onPointerDown}
          onPointerMove={isVideo ? undefined : onPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
        >
          {isVideo && photo.srcVideo ? (
            <video
              ref={videoRef}
              key={photo.id}
              className="max-h-[min(72dvh,900px)] max-w-[min(94vw,1400px)] bg-charcoal object-contain"
              src={photo.srcVideo}
              poster={photo.srcFull || photo.src}
              controls
              playsInline
              preload="metadata"
              width={photo.width ?? 720}
              height={photo.height ?? 1280}
            >
              <track kind="captions" />
            </video>
          ) : (
            <picture>
              {photo.srcFullAvif && (
                <source srcSet={photo.srcFullAvif} type="image/avif" />
              )}
              <img
                src={photo.srcFull}
                alt={photo.alt}
                className="max-h-[min(72dvh,900px)] max-w-[min(94vw,1400px)] object-contain"
                draggable={false}
                width={photo.width ?? 1080}
                height={photo.height ?? 1920}
              />
            </picture>
          )}
        </div>
      </div>

      <footer className="relative z-20 flex items-center justify-between px-5 py-4 md:px-10 md:py-5">
        <MagneticButton
          className="!text-off-white/60 hover:!text-off-white"
          onClick={goPrev}
          disabled={!canPrev}
          aria-label="Anterior"
        >
          Anterior
        </MagneticButton>

        <p className="px-3 text-center font-sans text-[9px] uppercase tracking-[0.16em] text-off-white/35 md:text-[10px] md:tracking-[0.18em]">
          {isVideo ? (
            <>
              <span className="md:hidden">Espacio · Desliza</span>
              <span className="hidden md:inline">Espacio · Flechas · Esc</span>
            </>
          ) : (
            <>
              <span className="md:hidden">Pellizca · Doble toque · Desliza</span>
              <span className="hidden md:inline">Rueda · Doble clic · Pellizco · Esc</span>
            </>
          )}
        </p>

        <MagneticButton
          className="!text-off-white/60 hover:!text-off-white"
          onClick={goNext}
          disabled={!canNext}
          aria-label="Siguiente"
        >
          Siguiente
        </MagneticButton>
      </footer>
    </div>,
    document.body,
  );
}
