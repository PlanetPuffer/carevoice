import animate from "tailwindcss-animate";
import defaultTheme from "tailwindcss/defaultTheme";
import type { Config } from "tailwindcss";

// Lets opacity modifiers such as bg-ink/5 work with the hex tokens in index.css.
const token = (name: string) => `color-mix(in srgb, var(--${name}) calc(<alpha-value> * 100%), transparent)`;

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "2rem" },
    extend: {
      colors: {
        ink: { DEFAULT: token("ink"), raised: token("ink-raised") },
        primary: {
          DEFAULT: token("primary"),
          hover: token("primary-hover"),
          soft: token("primary-soft"),
          strong: token("primary-strong"),
          foreground: "#FFFFFF",
        },
        accent: token("accent"),
        surface: token("surface"),
        card: token("card"),
        warn: { DEFAULT: token("warn"), ink: token("warn-ink"), soft: token("warn-soft") },
        muted: token("muted"),
        border: token("border"),
        ring: token("primary"),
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
