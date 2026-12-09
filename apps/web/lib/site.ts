/** Public facts about the site, used in metadata and the landing page. */
export const site = {
  name: "AuraFit",
  tagline: "Lift with a plan. See it work.",
  description:
    "A free, mobile-first workout tracker. Build your routines, log every set in two taps, and get clear progressive-overload suggestions for your next session.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
};
