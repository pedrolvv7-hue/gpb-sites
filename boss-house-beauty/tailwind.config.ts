import type { Config } from "tailwindcss";
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1c1714",
        cocoa: "#3b2a22",
        clay: "#9a6b4f",
        gold: "#b8945f",
        sand: "#e9dfd3",
        ivory: "#f7f2ec",
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      letterSpacing: { widest2: "0.32em" },
    },
  },
} satisfies Config;
