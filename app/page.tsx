import type { Metadata } from "next";

import { ScrollScene } from "@/components/ScrollScene";
import { page } from "@/scroll.config";

export const metadata: Metadata = { title: page.title, description: page.description, openGraph: { title: page.title, description: page.description } };

/** The landing: a short hero, the scroll scene, three reasons, one call to action. Everything is in scroll.config.ts. */
export default function Landing() {
  return (
    <main className="bg-[#0b0b0c] text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="text-[15px] font-semibold">{page.brand}</span>
        <a href={page.cta.href} className="rounded-full bg-white px-5 py-2 text-[14px] text-black">{page.cta.button}</a>
      </header>

      <section className="mx-auto max-w-3xl px-6 pb-16 pt-20 text-center">
        <p className="mb-4 text-[13px] uppercase tracking-[0.18em] text-white/60">{page.hero.eyebrow}</p>
        <h1 className="text-balance text-5xl font-semibold leading-[1.05] sm:text-7xl">{page.hero.heading}</h1>
        <p className="mx-auto mt-6 max-w-xl text-pretty text-lg text-white/70">{page.hero.text}</p>
      </section>

      <ScrollScene src={page.scene.src} title={page.scene.title} />

      <section className="mx-auto grid max-w-6xl gap-10 px-6 py-24 sm:grid-cols-3">
        {page.features.map((f) => (
          <div key={f.title}>
            <h2 className="mb-2 text-xl font-semibold">{f.title}</h2>
            <p className="text-white/70">{f.text}</p>
          </div>
        ))}
      </section>

      <section id="order" className="mx-auto max-w-3xl px-6 pb-32 text-center">
        <h2 className="text-balance text-4xl font-semibold sm:text-5xl">{page.cta.heading}</h2>
        <p className="mt-4 text-white/70">{page.cta.text}</p>
        <a href={page.cta.href} className="mt-8 inline-block rounded-full bg-white px-7 py-3 text-black">{page.cta.button}</a>
      </section>
    </main>
  );
}
