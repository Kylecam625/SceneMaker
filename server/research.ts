export const SEED_AUDIO_MODEL_ID = "bytedance/seed-audio-1.0";

export const seedAudioResearch = [
  "Seed Audio 1.0 is a fal.ai text-to-audio model served at https://fal.run/bytedance/seed-audio-1.0 with model ID bytedance/seed-audio-1.0.",
  "The prompt is the only required field. It is capped at 2048 characters and can reference audio inputs by order with @Audio1, @Audio2, and @Audio3.",
  "The model can generate natural sounding audio from text alone, up to 3 reference audio URLs, or a single image URL.",
  "Audio references and image references are mutually exclusive. Do not suggest both in one request.",
  "Reference audio accepts up to 3 URLs. Each reference clip should be up to 30 seconds, up to 10 MB, and wav, mp3, pcm, or ogg_opus.",
  "A reference image accepts one jpeg, png, or webp URL up to 10 MB. Use it for visual mood/scene guidance, but still write explicit acoustic instructions.",
  "Preset voices are optional. Available IDs include vivi_mixed_en_zh_ja_es_id, mindy_en_es_id_pt_zh, kian_en_zh, cedric_en_zh, sophie_en_zh, jean_en_zh, magnus_en_zh, mabel_en_zh, nadia_en_zh, opal_en_zh, pearl_en_zh, quentin_en_zh, corinne_mixed_en_zh, esther_mixed_en_zh, lyla_mixed_en_zh, tracy_es_zh, sandy_es_mixed_en_zh, felix_zh, celeste_zh, and monkey_king_zh.",
  "Output format values are wav, mp3, pcm, and ogg_opus. Default is mp3.",
  "Sample rate values are 8000, 16000, 24000, 32000, 44100, and 48000 Hz. Default is 24000.",
  "Speed and volume range from 0.5 to 2.0 with 1.0 as normal.",
  "Pitch ranges from -12 to 12 semitones with 0 as normal, where -12 lowers by one octave and 12 raises by one octave.",
  "This app is English-only. Director replies, prompt suggestions, spoken dialogue, narration, lyrics, and vocalizations should be in English.",
  "For spoken scenes, strong prompts name the speaker, vocal age/texture, language/accent if relevant, emotion, pacing, distance from microphone, and whether delivery is whispered, conversational, narrated, or shouted.",
  "For sound design scenes, strong prompts name foreground sounds, background ambience, acoustic space, movement, timing order, transitions, and how much silence or room tone to leave.",
  "For radio drama or podcast prompts, include scene setup, cast count, dialogue style, room tone, background bed, timing beats, dramatic pauses, and the intended duration.",
  "For Foley prompts, specify materials, surface, distance, rhythm, transient sharpness, reverb/room size, and whether sounds are isolated or layered.",
  "When using @Audio references, explicitly assign each marker a role: match voice timbre, borrow room tone, borrow ambience, borrow rhythm, or use only as a subtle texture.",
  "Avoid overloading prompts with contradictory style directions. Prefer one clear acoustic target, one emotional direction, and a short ordered cue list.",
  "Keep prompt text concrete and production-oriented. Use words an audio director would use: close-mic, off-axis, mono room tone, stereo rain bed, dry narration, distant traffic, low-pass radio speaker, compressed intercom, wide exterior reverb.",
  "Use numeric controls for global speed, volume, pitch, output format, and sample rate instead of repeating those as prose unless they affect the creative direction.",
  "If the user asks for variations, vary one axis at a time: voice performance, setting/ambience, pacing/tension, mic treatment, or reference usage.",
];

export const seedAudioPromptFramework = [
  "Template: Generate [duration/length] of [audio type] set in [place]. Foreground: [main source/action]. Background: [ambience bed]. Performance: [voice/emotion/pacing]. Mic/space: [distance, dryness, reverb, stereo/mono]. Timing: [ordered beats and pauses].",
  "Reference template: Use @Audio1 only for [timbre/ambience/rhythm], @Audio2 for [secondary texture], and keep the generated content original.",
  "Image template: Use the image as mood and scene reference only; generate audio that sounds like [visible location/material/weather/time] with explicit foreground and background layers.",
  "Quality check: Does the prompt define what starts first, what remains in the background, what changes over time, and what should be avoided?",
  "Quality check: Does the prompt fit under 2048 characters and avoid asking for unsupported field values?",
  "Quality check: If referenceMode is audio, are @Audio markers used correctly? If referenceMode is image, are @Audio markers absent?",
];
