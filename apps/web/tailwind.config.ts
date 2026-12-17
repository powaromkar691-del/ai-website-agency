import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#0a0c10",
        surface: "#11141a",
        elevated: "#171b23",
        line: "#252a34",
        muted: "#858c9b",
        accent: "#8b91ff",
      },
    },
  },
  plugins: [],
};

export default config;
