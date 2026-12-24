/** @type {import('tailwindcss').Config} */

// Colours are CSS variables (defined in src/index.css) holding bare RGB
// channels, so opacity modifiers still work: `bg-accent/10`, `border-line/50`.
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: token("canvas"),
        surface: {
          DEFAULT: token("surface"),
          2: token("surface-2"),
          3: token("surface-3"),
        },
        line: {
          DEFAULT: token("line"),
          strong: token("line-strong"),
        },
        fg: {
          DEFAULT: token("fg"),
          muted: token("fg-muted"),
          subtle: token("fg-subtle"),
        },
        accent: {
          DEFAULT: token("accent"),
          strong: token("accent-strong"),
          fg: token("accent-fg"),
        },
        // Chart marks, strongest first.
        data: {
          DEFAULT: token("data"),
          2: token("data-2"),
          3: token("data-3"),
        },
        danger: token("danger"),
        warn: token("warn"),
        info: token("info"),
        honey: token("honey"),
      },
      fontFamily: {
        sans: ['"Inter Variable"', '"Inter Fallback"', "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono Variable"', "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      // One scale for the whole app. The four display sizes grow with the
      // window; everything a reader works with stays put.
      fontSize: {
        "2xs": ["13px", "18px"],
        xs: ["13.5px", "19px"],
        sm: ["15px", "23px"],
        base: ["16px", "25px"],
        lg: ["17px", "26px"],
        xl: ["20px", "28px"],
        "2xl": ["24px", "30px"],
        "3xl": ["28px", "34px"],
        question: ["clamp(17px, 1.5vw, 21px)", { lineHeight: "1.35", letterSpacing: "-0.01em" }],
        lede: ["clamp(16px, 1.35vw, 19px)", { lineHeight: "1.5" }],
        h2: ["clamp(27px, 3vw, 42px)", { lineHeight: "1.12", letterSpacing: "-0.028em" }],
        h1: ["clamp(31px, 4.7vw, 66px)", { lineHeight: "1.07", letterSpacing: "-0.034em" }],
      },
      // Two weights. 560 is where Inter's optical size reads as confident
      // without going heavy; the old names all mean it.
      fontWeight: { medium: "560", semibold: "560" },
      // Where the five questions fit in the header, and where the age of the
      // newest event fits beside them.
      screens: { nav: "1080px", wide: "1240px" },
      spacing: { section: "clamp(80px, 9vw, 128px)" },
    },
  },
  plugins: [],
};
