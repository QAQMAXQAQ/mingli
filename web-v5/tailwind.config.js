export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: "var(--bg-base)",
        panel: "var(--bg-card)",
        panelLight: "var(--bg-card-alt)",
        line: "var(--border-line)",
        gold: "var(--accent)",
        goldSoft: "var(--accent-soft)",
        ink: "var(--text-main)",
        inkMuted: "var(--text-muted)",
        btnInk: "var(--btn-ink)",
      },
    },
  },
  plugins: [],
};
