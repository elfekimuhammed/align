// Sample library used only by tests and browser checks. The app itself ships empty.
import { initial, uid } from "./model.js";
export function sample() {
  const tenets = [
    ["Optimism", "I see possibilities rather than limitations."],
    ["Ambition", "I pursue my potential."],
    ["Health", "I protect my physical and mental well-being."],
    ["Curiosity", "I remain eager to learn and understand."],
  ].map(([name, detail]) => ({ name, detail, id: uid() }));
  const points = [
    ["Stress", "How well did I handle pressure?", 2],
    ["Mood", "Did I respond to my feelings with care?", 0, 2],
    ["Drive", "Did I pursue what matters to me?", 1],
    ["Discipline", "Did I follow through on my intentions?", 1],
    ["Health", "Did I care for my body and mind?", 2],
    ["Learning", "Did I make room for new ideas?", 3],
  ].map(([name, detail, ...tags]) => ({
    id: uid(),
    name,
    detail,
    tags: tags.map((i) => tenets[i].id),
  }));
  const stacks = [
    {
      name: "Morning routine",
      id: uid(),
      detail: "After waking up",
      steps: ["Wake up", "Wash up", "Yoga", "Prep", "Work"].map((name, i) => ({
        name,
        id: uid(),
        minutes: [5, 5, 10, 30, 0][i],
      })),
    },
  ];
  return { ...initial(), name: "Alex", tenets, points, stacks };
}
