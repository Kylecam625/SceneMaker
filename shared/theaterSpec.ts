export const DEFAULT_THEATER_STYLE = "cinematic_realism";
export const MIN_THEATER_SCENE_COUNT = 3;
export const MAX_THEATER_SCENE_COUNT = 10;
export const DEFAULT_THEATER_SCENE_COUNT = 5;
export const THEATER_SCENE_COUNT_OPTIONS = [3, 4, 5, 6, 7, 8, 9, 10] as const;

export const THEATER_STYLE_OPTIONS = [
  {
    id: "cinematic_realism",
    label: "Cinematic Realism",
    prompt:
      "Cinematic realism: grounded live-action still, natural lensing, believable materials, cohesive lighting, subtle film grain.",
  },
  {
    id: "anime",
    label: "Anime",
    prompt:
      "Anime: expressive animation still, clean linework, detailed backgrounds, cinematic color grading, emotionally readable poses.",
  },
  {
    id: "graphic_novel",
    label: "Graphic Novel",
    prompt:
      "Graphic novel: inked panel style, bold shadows, controlled color palette, dramatic composition, clear silhouette design.",
  },
  {
    id: "clay_3d",
    label: "Clay / 3D",
    prompt:
      "Clay and stylized 3D: tactile miniature scene, soft studio lighting, sculpted materials, charming handmade texture.",
  },
  {
    id: "noir",
    label: "Noir",
    prompt:
      "Noir: restrained monochrome or near-monochrome palette, hard light, deep shadows, rain-slick contrast, moody suspense.",
  },
  {
    id: "watercolor",
    label: "Watercolor",
    prompt:
      "Watercolor: hand-painted texture, atmospheric washes, soft edges, gentle pigment blooms, expressive but coherent detail.",
  },
] as const;

export type TheaterStyleId = (typeof THEATER_STYLE_OPTIONS)[number]["id"];
export type TheaterSceneCount = (typeof THEATER_SCENE_COUNT_OPTIONS)[number];

const THEATER_STYLE_SET = new Set<string>(THEATER_STYLE_OPTIONS.map((style) => style.id));
const THEATER_SCENE_COUNT_SET = new Set<number>(THEATER_SCENE_COUNT_OPTIONS);

export function normalizeTheaterStyle(value: unknown): TheaterStyleId {
  return typeof value === "string" && THEATER_STYLE_SET.has(value)
    ? (value as TheaterStyleId)
    : DEFAULT_THEATER_STYLE;
}

export function normalizeTheaterSceneCount(value: unknown): TheaterSceneCount {
  const count = typeof value === "string" ? Number(value) : value;
  return typeof count === "number" && Number.isInteger(count) && THEATER_SCENE_COUNT_SET.has(count)
    ? (count as TheaterSceneCount)
    : DEFAULT_THEATER_SCENE_COUNT;
}

export function theaterStyleById(value: unknown) {
  const styleId = normalizeTheaterStyle(value);
  return THEATER_STYLE_OPTIONS.find((style) => style.id === styleId) || THEATER_STYLE_OPTIONS[0];
}

export function theaterStylePrompt(value: unknown) {
  return theaterStyleById(value).prompt;
}
