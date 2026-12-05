import Script from "next/script";

/**
 * The scroll scene: one div and Apiway's scroll player. The player draws the video frame by frame as the page
 * scrolls, keeps it sharp on any screen and loads the frames as they are needed — a plain <video> stutters when it
 * is driven by the scroll, which is why this is a player and not a video tag.
 */
export function ScrollScene({ src, title }: { src: string; title: string }) {
  return (
    <>
      <div data-apiway-scene data-src={src} data-speed="normal" data-title={title} />
      <Script src="https://apiway.ai/scroll-embed.js" strategy="afterInteractive" />
    </>
  );
}
