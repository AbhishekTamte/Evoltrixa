
/** @type {import('tailwindcss').Config} */

export default {
  content: [
    "./index.html",
    "./src/**/*.{ts,tsx}",
  ],

  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef2ff",
          100: "#e0e7ff",
          200: "#c7d2fe",
          300: "#a5b4fc",
          400: "#818cf8",
          500: "#6366f1",
          600: "#4f46e5",
          700: "#4338ca",
          800: "#3730a3",
          900: "#312e81",
          950: "#1e1b4b",
        },

        accent: "#7c3aed",
        canvas: "#f8fafc",
        surface: "#ffffff",
        ink: "#1e293b",
        muted: "#64748b",
        line: "#e2e8f0",
      },

      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },

      backgroundImage: {
        "brand-gradient":
          "linear-gradient(110deg, #4f46e5, #7c3aed)",
      },

      boxShadow: {
        card: "0 1px 3px rgba(15, 23, 42, 0.05)",
        subtle: "0 2px 6px rgba(15, 23, 42, 0.06)",
        elevated: "0 4px 12px rgba(15, 23, 42, 0.08)",
      },
    },
  },

  plugins: [],
};
