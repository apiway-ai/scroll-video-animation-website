/**
 * The whole page in one file: the words, and the scroll scene that plays as the visitor scrolls.
 * Your own scene: make it with Apiway Product Scroll (AGENTS.md → «Your own scroll video») and paste its address.
 */
export const page = {
  brand: "Lounge One",
  title: "Lounge One — the armchair that turns any corner into a reading room",
  description: "Solid oak frame, wool bouclé, hand-sewn seams. Scroll to see every side of it.",

  hero: {
    eyebrow: "New · Autumn collection",
    heading: "The armchair you sink into",
    text: "Scroll down and the chair turns to show you every side.",
  },

  /** The scene's address from Product Scroll (`data-src` in its embed code). This one is Apiway's demo. */
  scene: { src: "https://apiway.ai/scroll/b76ec6d6ef/", title: "Lounge One armchair" },

  features: [
    { title: "Solid oak", text: "A frame that outlives the sofa next to it." },
    { title: "Wool bouclé", text: "Soft, warm and hard to stain." },
    { title: "Made by hand", text: "Every seam sewn in our workshop." },
  ],

  cta: { heading: "Sit in it this week", text: "Free delivery and 30 days to change your mind.", button: "Order now", href: "#order" },
};
