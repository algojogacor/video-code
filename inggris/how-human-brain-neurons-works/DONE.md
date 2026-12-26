# DONE: how-human-brain-neurons-works

**Every Thought You Have Hits a Dead End** (English, 35 s, 1080x1920, 30 fps)

Paradox: the spark that carries a thought reaches the end of its cell and can't
get across. Payoff: that dead end is where a cell can say no. The last frame
matches the first, so the video loops.

## Render

```bash
node shared/render.mjs inggris/how-human-brain-neurons-works
```

## Files

- `scene.js`: 8 sets, 13 shots, one per script line
- `index.html`: redirect to the shared player
- `script.txt`, `script.json`: 13 sentences and their caption chunks, with timing
- `factsheet.md`: each claim, its source, and the simplifications
- `caption.txt`, `meta.json`

## Checked

- `node --check` passes; `script.json` and `meta.json` parse
- Duration is 35 s in the scene, `script.json` and `meta.json`
- Sentences match `script.txt` line for line; captions cover 0 to 34.5 s
- 8 sampled times gave identical pixels when seeked forward and then backward
- About 50 preview frames reviewed across all shots, most at reduced size

## Known flaws

- **No full render was made**, as instructed. Motion between the sampled frames
  has not been watched at 30 fps.
- **Voiceover timing is an estimate** 100 words in 34.4 s). No TTS was
  run. The tightest line is "A wire can only pass it on." (1.85 s). If a line
  runs long, adjust `T` at the top of `scene.js` and the times
  in `script.json` together.
- **Slow without a GPU.** The vote shot is the heaviest: 1,500 contacts update
  every frame.
- **Some captions sit on top of objects** in the crowd, wire and "it fires" shots.
  They stay readable because of the black outline.
- **"About a millivolt" is a simplification.** Real inputs range widely; see
  `factsheet.md`.
- **One source was seen only in search results** (NCBI NBK11164, for the wire
  comparison), because the site blocked automated reading.
