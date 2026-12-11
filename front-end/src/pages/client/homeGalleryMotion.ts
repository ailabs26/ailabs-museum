import { gsap } from 'gsap';
import { Flip } from 'gsap/Flip';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(Flip, ScrollTrigger);

export function startHomeGalleryMotion(stage: HTMLElement) {
  const photo = stage.querySelector<HTMLElement>('[data-gallery-photo="primary"]');
  const supportingPhotos = stage.querySelectorAll<HTMLElement>('[data-gallery-photo="supporting"]');
  const target = stage.querySelector<HTMLElement>('[data-gallery-target]');
  const caption = stage.querySelector<HTMLElement>('[data-gallery-caption]');
  if (!photo || !target || !caption) return;

  stage.dataset.galleryMotion = 'true';
  let context: gsap.Context | undefined;
  let frame = 0;

  const build = () => {
    context?.revert();
    context = gsap.context(() => {
      // Measure the untouched tile and fit that same element into the larger frame.
      const expansion = Flip.fit(photo, target, { duration: 1, ease: 'none' }) as gsap.core.Tween;
      const timeline = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: stage,
          start: () => `top top+=${document.querySelector('header')?.offsetHeight ?? 81}`,
          end: () => `+=${Math.round(stage.clientHeight * 0.85)}`,
          pin: true,
          scrub: true,
        },
      });

      timeline.add(expansion, 0);
      timeline.to(photo, { duration: 1, borderRadius: 0 }, 0);
      if (supportingPhotos.length) {
        timeline.to(supportingPhotos, {
          x: (index) => index === 0 ? -32 : 32, y: 20, opacity: 0, duration: 0.72,
        }, 0);
      }
      timeline.to(caption, { '--gallery-caption-opacity': 1, duration: 0.18 }, 0.82);
      timeline.set(caption, { '--gallery-caption-pointer': 'auto' }, 0.95);
    }, stage);
    ScrollTrigger.refresh();
  };

  build();
  // Re-measure both rectangles when the CSS grid or the destination changes size.
  let width = target.clientWidth;
  let height = target.clientHeight;
  const observer = new ResizeObserver(() => {
    if (target.clientWidth === width && target.clientHeight === height) return;
    width = target.clientWidth;
    height = target.clientHeight;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(build);
  });
  observer.observe(target);

  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    context?.revert();
    delete stage.dataset.galleryMotion;
  };
}
