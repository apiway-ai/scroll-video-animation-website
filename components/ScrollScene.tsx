import Script from "next/script";

/**
 * The scroll scene: one div and the open-source Apiway scroll player (public/apiway-scroll-player.js, MIT). The player draws the video frame by frame as the page
 * scrolls, keeps it sharp on any screen and loads the frames as they are needed — a plain <video> stutters when it
 * is driven by the scroll, which is why this is a player and not a video tag.
 */
export function ScrollScene({ src, title }: { src: string; title: string }) {
  return (
    <>
      <div data-apiway-scene data-src={src} data-speed="normal" data-title={title} />
      <Script src="/apiway-scroll-player.js" strategy="afterInteractive" />
    </>
  );
}
