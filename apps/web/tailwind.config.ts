import animate from "tailwindcss-animate";
import defaultTheme from "tailwindcss/defaultTheme";
import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "2rem" },
    extend: {
      colors: {
        ink: { DEFAULT: "var(--ink)", raised: "var(--ink-raised)" },
        primary: {
          DEFAULT: "var(--primary)",
          hover: "var(--primary-hover)",
          soft: "var(--primary-soft)",
          strong: "var(--primary-strong)",
          foreground: "#FFFFFF",
        },
        accent: "var(--accent)",
        surface: "var(--surface)",
        card: "var(--card)",
        warn: { DEFAULT: "var(--warn)", ink: "var(--warn-ink)", soft: "var(--warn-soft)" },
        muted: "var(--muted)",
        border: "var(--border)",
        ring: "var(--primary)",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 4px)",
        sm: "calc(var(--radius) - 6px)",
      },
      fontFamily: {
        sans: ["Inter Variable", ...defaultTheme.fontFamily.sans],
        display: ["Fraunces", "Georgia", ...defaultTheme.fontFamily.serif],
      },
      boxShadow: {
        card: "0 1px 2px rgb(11 34 54 / 0.04)",
        pop: "0 12px 32px -12px rgb(11 34 54 / 0.25)",
      },
    },
  },
  plugins: [animate],
} satisfies Config;
