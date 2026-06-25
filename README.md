# Seed Audio Studio

A local web studio for `bytedance/seed-audio-1.0` on fal.ai. It includes:

- Full Seed Audio controls: prompt, voice, reference mode, audio or image file upload, hosted reference URLs, output format, sample rate, speed, volume, and pitch.
- Local previous-generation history with playback, download, copy, and regenerate controls.
- A structured Seed Audio Director grounded in the model schema, reference rules, ranges, and prompt-writing research.
- Persistent dark/light mode with dark mode as the default.
- Server-side provider calls so API keys are not shipped to the browser bundle.

## Run

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

## Configuration

Runtime secrets belong in `.env.local`, which is ignored by git.

Required for audio generation:

```bash
FAL_KEY=...
```

Required for the live AI Audio Director:

```bash
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-5.5
OPENAI_MODE=instant
```

If `OPENAI_API_KEY` is missing, the Audio Director stays usable with a local Seed Audio-specific fallback, and the UI shows the OpenAI director status as missing.

## Verify

```bash
npm run test
npm run build
```

Production preview:

```bash
npm run preview
```

The server exposes safe provider status at `/api/config`; it never returns secret values.

Reference uploads use `/api/upload-reference`, upload selected local files to fal storage on the server, then place the returned hosted URL into the generation request.

The Audio Director uses `/api/director` and returns `{ ready, reply, title, seed_prompt, settings }`. The legacy `/api/prompt-coach` path remains as a compatibility alias for the same response shape.
