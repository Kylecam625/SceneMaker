export const randomPromptStarters = [
  "Make a tense scene in a quiet diner.",
  "Create a funny argument in a spaceship.",
  "Make a spooky phone call at midnight.",
  "Create a calm rainy city scene.",
  "Make an action scene during a train ride.",
  "Create a strange radio message from the desert.",
  "Make a cozy scene inside a late-night bakery.",
  "Create a dramatic conversation in an elevator.",
  "Make a mysterious scene at an empty hotel.",
  "Create a playful chase through a busy market.",
];

export function pickRandomPrompt(currentInput = "", random = Math.random) {
  const current = currentInput.trim();
  const pool = randomPromptStarters.filter((prompt) => prompt !== current);
  const candidates = pool.length ? pool : randomPromptStarters;
  const randomValue = Math.min(0.999999999, Math.max(0, random()));
  return candidates[Math.floor(randomValue * candidates.length)] || randomPromptStarters[0];
}
