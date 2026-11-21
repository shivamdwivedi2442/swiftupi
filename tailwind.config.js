/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/app/**/*.{js,jsx,mdx}", "./src/components/**/*.{js,jsx,mdx}"],
  theme: {
    extend: {
      colors: {
        background: "#09090B",
        primary: "#10B981",
        secondary: "#06B6D4",
        card: "#18181B",
        border: "#27272A",
        text: "#FAFAFA",
        muted: "#A1A1AA",
      },
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};
