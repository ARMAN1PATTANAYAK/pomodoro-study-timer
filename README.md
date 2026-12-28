# FocusRing — Pomodoro Study Timer

A clean, distraction-free Pomodoro study timer and task checklist built with plain **HTML, CSS, and JavaScript**. Works completely offline with no external libraries or audio files.

## Features

- Focus, Short Break, and Long Break modes with smooth SVG circular progress ring
- Customizable timer durations (persisted in `localStorage`)
- Built-in gentle chime using the Web Audio API (with mute toggle)
- Live countdown in the browser tab title
- Daily session counter and focused minutes tracker
- Study task checklist — click any task to mark it as your active task
- Keyboard shortcuts: `Space` (Start/Pause), `R` (Reset)
- Light and dark mode toggle

## How to Run

Simply open `index.html` in any modern web browser.

## Project Structure

```text
pomodoro-study-timer/
├── index.html   # Layout and semantic markup
├── styles.css   # Styling, ring animations, and dark/light themes
├── app.js       # Timer engine, Web Audio chime, tasks, localStorage
├── .gitignore
├── LICENSE
└── README.md
```

## What I Learned

- Managing countdown timers cleanly with `setInterval` and `clearInterval`
- Animating SVG circles using `stroke-dasharray` and `stroke-dashoffset`
- Synthesizing notification sounds with the Web Audio API
- Keyboard accessibility and persisting daily state in `localStorage`

## License

MIT License — see [LICENSE](LICENSE).
