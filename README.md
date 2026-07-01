# SceneMaker

SceneMaker is a local-first Seed Audio studio for `bytedance/seed-audio-1.0`. You run the UI and Express server on your machine, chat with an assistant to shape a scene, validate or edit the Seed Audio prompt, generate audio through fal.ai, and keep the generated files in a local `data/` folder.

External services are only used for provider work:

- OpenAI writes and revises chat-driven prompt drafts.
- fal.ai runs Seed Audio generation and stores temporary uploaded references.
- Generated audio, prompts, metadata, request bodies, logs, and copied reference files are saved locally.

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://127.0.0.1:5173`.

## Configuration

Secrets belong in `.env.local`, which is ignored by git.

```env
FAL_KEY=
OPENAI_API_KEY=
OPENAI_MODEL=gpt-5.5
OPENAI_MODE=instant
PORT=5173
SCENEMAKER_DATA_DIR=./data
```

`FAL_KEY` is required to generate audio and upload references. `OPENAI_API_KEY` is required for live chat prompt drafting. If a key is missing, the app still loads and shows the missing provider status.

## Local Files

By default, local project data is saved under `./data`:

```txt
data/
  generations/
    index.json
    gen_.../
      audio.mp3
      meta.json
      prompt.txt
      request.json
      logs.json
  references/
    ref_.../
      original.wav
      meta.json
```

Change the folder with `SCENEMAKER_DATA_DIR`. The `data/` folder is gitignored.

## Workflow

1. Chat naturally about the scene.
2. Ask for the final prompt when ready.
3. Review or edit the Seed Prompt card.
4. Use Validate to check prompt length, references, voice, format, sample rate, speed, volume, and pitch.
5. Generate audio. The server downloads the fal audio URL immediately and saves it locally.
6. Use the Library to play, download, reuse, copy, or delete saved generations.

## Commands

```bash
npm run dev
npm run test
npm run typecheck
npm run build
npm run preview
```

## API Notes

- `GET /api/config` returns provider/data-dir status without secret values.
- `POST /api/chat` returns conversational replies or validated prompt drafts.
- `POST /api/validate-draft` validates a prompt without generating audio.
- `POST /api/generate` calls fal, saves returned audio locally, and returns a local generation object.
- `GET /api/generations` lists the local library.
- `GET /api/generations/:id/download` downloads the local audio file.
- `DELETE /api/generations/:id` removes local generation files and index entry.

`/api/director` and `/api/prompt-coach` remain compatibility aliases for older clients.

## Troubleshooting

- Missing `FAL_KEY`: generation and reference upload return a clear server error; add `FAL_KEY` to `.env.local` and restart `npm run dev`.
- Missing `OPENAI_API_KEY`: chat prompt drafting returns a setup error; add the key and restart.
- Failed local save: confirm `SCENEMAKER_DATA_DIR` points to a writable folder.
- Library empty after refresh: check `GET /api/generations` and confirm `data/generations/index.json` exists.
- Download opens a remote URL: restart the dev server so `/api/generate` uses the local-first storage code.
- Mobile layout issues after edits: run the app and check widths at 320, 390, 430, 768, 1024, and desktop.
