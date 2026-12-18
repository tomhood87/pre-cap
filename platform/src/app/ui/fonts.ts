import { Caveat, Figtree, Fraunces } from "next/font/google";

// The TourPostcard type system: Fraunces for display, Figtree for text,
// Caveat for handwritten eyebrows and notes. Self-hosted by Next at build.
export const display = Fraunces({ subsets: ["latin"], weight: ["600", "800"], style: ["normal", "italic"], variable: "--font-display", display: "swap" });
export const body = Figtree({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-body", display: "swap" });
export const hand = Caveat({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-hand", display: "swap" });

export const fontClasses = `${display.variable} ${body.variable} ${hand.variable}`;
