import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import ScrollTrigger from "gsap/ScrollTrigger";
import type { GalleryPhoto } from "../../data/photos";
import GalleryLightbox from "./GalleryLightbox";
import ParallaxMedia from "./ParallaxMedia";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

interface GalleryProps {
  photos: GalleryPhoto[];
}

export default function Gallery({ photos }: GalleryProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;

    const items = grid.querySelectorAll<HTMLElement>("[data-gallery-item]");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isTouch =
      window.matchMedia("(pointer: coarse)").matches ||
      window.matchMedia("(max-width: 768px)").matches;

    const ctx = gsap.context(() => {
      if (reduce) {
        gsap.set(items, { opacity: 1, filter: "none", y: 0 });
        return;
      }

      gsap.fromTo(
        items,
        { opacity: 0, filter: isTouch ? "none" : "blur(8px)", y: isTouch ? 12 : 28 },
        {
          opacity: 1,
          filter: "none",
          y: 0,
          duration: isTouch ? 0.55 : 1,
          ease: "power2.out",
          stagger: isTouch ? 0.04 : 0.08,
          scrollTrigger: {
            trigger: grid,
            start: "top 92%",
            once: true,
          },
        },
      );
    }, grid);

    return () => ctx.revert();
  }, [photos]);

  return (
    <>
      <div
        ref={gridRef}
        className="mx-auto grid max-w-6xl gap-7 px-5 pb-24 sm:gap-8 sm:px-6 md:grid-cols-2 md:gap-10 md:px-10 md:pb-36"
      >
        {photos.map((photo, index) => {
          const isVideo = photo.mediaType === "video";

          return (
            <figure
              key={photo.id}
              data-gallery-item
              className="group"
              style={{ opacity: 0 }}
            >
              <button
                type="button"
                className="relative block w-full cursor-zoom-in overflow-hidden text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-charcoal/40"
                onClick={() => setActiveIndex(index)}
                aria-label={isVideo ? `Reproducir: ${photo.alt}` : `Ampliar: ${photo.alt}`}
              >
                <ParallaxMedia className="aspect-[3/4] w-full bg-sand/30" speed={0.14}>
                  {isVideo ? (
                    <video
                      src={photo.srcVideo || photo.src}
                      poster={photo.src !== photo.srcVideo ? photo.src : undefined}
                      className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                      muted
                      playsInline
                      preload="metadata"
                      width={photo.width ?? 720}
                      height={photo.height ?? 1280}
                    />
                  ) : (
                    <picture>
                      {photo.srcAvif && <source srcSet={photo.srcAvif} type="image/avif" />}
                      <img
                        src={photo.src}
                        alt={photo.alt}
                        className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                        width={photo.width ?? 900}
                        height={photo.height ?? 1200}
                        loading={index < 2 ? "eager" : "lazy"}
                        decoding="async"
                      />
                    </picture>
                  )}
                </ParallaxMedia>

                {/* En móvil el hover no existe: pista siempre visible */}
                <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-charcoal/55 to-transparent px-4 py-5 opacity-100 transition-opacity duration-500 md:opacity-0 md:group-hover:opacity-100">
                  <span className="font-sans text-[10px] uppercase tracking-[0.18em] text-off-white">
                    {isVideo ? "Ver · Reproducir" : "Ver · Ampliar"}
                  </span>
                </span>

                {isVideo && (
                  <span
                    className="pointer-events-none absolute left-4 top-4 rounded-sm bg-charcoal/35 px-2 py-1 font-sans text-[10px] uppercase tracking-[0.16em] text-off-white backdrop-blur-sm"
                    aria-hidden="true"
                  >
                    Video
                  </span>
                )}
              </button>

              <figcaption className="mt-3 flex flex-col gap-1 sm:mt-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <span className="font-serif text-base text-charcoal sm:text-lg">{photo.alt}</span>
                <span className="font-sans text-[11px] uppercase tracking-[0.14em] text-charcoal/45">
                  {photo.meta}
                </span>
              </figcaption>
            </figure>
          );
        })}
      </div>

      {activeIndex !== null && (
        <GalleryLightbox
          photos={photos}
          index={activeIndex}
          onClose={() => setActiveIndex(null)}
          onChange={setActiveIndex}
        />
      )}
    </>
  );
}
