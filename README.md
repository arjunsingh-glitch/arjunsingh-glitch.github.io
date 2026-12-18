# arjunsingh-glitch.github.io

My personal site: **[arjunsingh-glitch.github.io](https://arjunsingh-glitch.github.io)**

Plain HTML, CSS and JavaScript. No framework, no build step, no dependencies.

## The intro

The opening animation is a small particle engine on a 2D canvas (`assets/intro.js`):

1. An oscilloscope trace sweeps across the screen.
2. The signal is overdriven and **clips**: flat tops, like an amplifier driven too hard. It is a nod to the [eSim Simulation Doctor](https://github.com/arjunsingh-glitch/esim-simulation-doctor), which detects exactly that.
3. The trace breaks into particles, which fly to points sampled from the rendered name.
4. The name bursts, and the particles become the drifting background, which moves away from the pointer.

It plays once per session. It can be skipped with the button, Esc, Enter, Space, a scroll or a tap. Under `prefers-reduced-motion` it is skipped and the background is drawn once as a still image.

## Run locally

```bash
python -m http.server 5173
# open http://127.0.0.1:5173
```

## Structure

```
index.html          content
assets/styles.css   layout and theme
assets/intro.js     intro animation + background field
assets/main.js      scroll reveal, active nav link, number counters
resume.pdf          current resume
```
