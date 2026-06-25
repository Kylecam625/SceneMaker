# Implementation Notes

## Phase 1 Baseline

- `npm install`: passed.
- `npm run test`: passed, 20 tests.
- `npm run typecheck`: passed.
- `npm run build`: passed.

## Phase 1 Changes

- Added `.env.example` for local API key and data directory setup.
- Added `data/` to `.gitignore` for local generated files.
- Added `shared/seedAudioSpec.ts` as the shared source of truth for Seed Audio model ID, prompt limits, output formats, sample rates, voice IDs, and defaults.

## Phase 2 Changes

- Added `server/storage.ts` for local `data/generations` and `data/references` storage.
- `/api/generate` now downloads the fal audio URL server-side, saves audio and metadata locally, and returns a persistent local generation object.
- Added local generation list, get, download, media, and delete routes.
- Reference uploads are still sent to fal storage, and are also copied locally under `data/references`.
- The frontend library now loads from `/api/generations` and uses local download URLs.

## Phase 3 Changes

- Added `server/seedAudioValidation.ts` with reusable draft validation for prompt length, reference markers, reference mode conflicts, supported voices, output format, sample rate, speed, volume, and pitch.
- Added `/api/validate-draft` for validating draft prompts without generating audio.
- Added focused validator tests for character limits, @Audio markers, fake @Image syntax, combined references, and unsupported settings.

## Phase 4 Changes

- Added `server/chat.ts` with a simple conversational `/api/chat` contract, strict JSON response schema, and the single `validate_seed_audio_draft` OpenAI tool.
- `/api/chat` now validates draft prompts server-side before returning them to the UI.
- `/api/director` and `/api/prompt-coach` remain as compatibility wrappers around the new chat flow.
- The frontend chat call now uses `/api/chat` and surfaces OpenAI/setup errors instead of generating an offline fallback prompt.

## Phase 5 Changes

- Split the React UI into focused components under `src/components`, hooks under `src/hooks`, and API/format helpers under `src/lib`.
- Removed the fake rail navigation from the rendered app.
- Rebuilt the main flow around Chat, Seed Prompt, Advanced Settings, and Library.
- Advanced Seed Audio controls are collapsed by default.
- The prompt card supports manual edits, copy, validate, and generate actions.

## Phase 6 Changes

- Rewrote `src/styles.css` as a mobile-first responsive layout.
- Verified no horizontal overflow or clipped interactive controls at 320, 390, 430, 768, and 1024px widths in the in-app Browser.
- Verified chat input and prompt actions have at least 44px tap targets.
- Verified the rendered app has meaningful content, no framework overlay, and no browser console warnings/errors.

## Phase 7 Final Verification

- `npm run test`: passed, 37 tests.
- `npm run typecheck`: passed.
- `npm run build`: passed.
- Browser QA passed at desktop and 320, 390, 430, 768, and 1024px widths.
- Local library refresh persistence was verified with a dummy local generation written through `server/storage.ts`, loaded in the browser after refresh, then deleted through `DELETE /api/generations/:id`.
