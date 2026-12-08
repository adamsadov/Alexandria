/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/ui/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ["var(--ax-font-display)"],
        text: ["var(--ax-font-text)"],
      },
      colors: {
        // Alexandria palette (src/styles/alexandria-palette.css, DESIGN.md)
        ax: {
          paper: "var(--ax-paper)",
          raised: "var(--ax-paper-raised)",
          surface: "var(--ax-surface)",
          line: "var(--ax-line)",
          ink: "var(--ax-ink)",
          muted: "var(--ax-muted)",
          accent: {
            DEFAULT: "var(--ax-accent)",
            hover: "var(--ax-accent-hover)",
            ink: "var(--ax-accent-ink)",
            tint: "var(--ax-accent-tint)",
          },
          deep: {
            DEFAULT: "var(--ax-deep)",
            surface: "var(--ax-deep-surface)",
            ink: "var(--ax-deep-ink)",
            muted: "var(--ax-deep-muted)",
          },
          gold: "var(--ax-gold)",
          brass: "var(--ax-brass)",
          star: "var(--ax-star)",
          heart: "var(--ax-heart)",
        },
        background: "var(--background)",
        foreground: "var(--foreground)",
        card: {
          DEFAULT: "var(--card-background)",
          foreground: "var(--card-foreground)",
        },
        border: "var(--border)",
        primary: {
          DEFAULT: "#111111",
          foreground: "var(--primary-foreground)",
        },
      },
    },
  },
  plugins: [],
};