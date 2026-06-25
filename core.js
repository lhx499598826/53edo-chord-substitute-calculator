const ChordCore = (() => {
  const EDO = 53;

  const DYAD_PARTIALS = [
    [2, 3],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 8],
    [8, 9],
    [9, 10],
    [10, 11],
    [11, 12],
    [5, 7],
    [7, 9],
    [8, 11],
  ];

  const TRIAD_PARTIALS = [
    [4, 5, 6],
    [5, 6, 7],
    [6, 7, 8],
    [7, 8, 9],
    [8, 9, 10],
    [9, 10, 11],
    [10, 11, 12],
    [6, 7, 9],
    [4, 5, 7],
    [4, 6, 7],
    [7, 9, 11],
    [8, 10, 11],
    [8, 11, 12],
    [8, 9, 11],
  ];

  function moduloStep(step) {
    const value = step % EDO;
    return value < 0 ? value + EDO : value;
  }

  function stepForRatio(numerator, denominator = 1) {
    return Math.round(EDO * Math.log2(numerator / denominator));
  }

  function offsetForPartial(partial) {
    return moduloStep(stepForRatio(partial));
  }

  function makeTemplate(partials) {
    const offsets = [...new Set(partials.map(offsetForPartial))].sort((a, b) => a - b);
    return {
      label: partials.join(":"),
      partials,
      offsets,
      intervals: intervalsFor(offsets),
    };
  }

  function templatesFor(mode) {
    const source = mode === "dyad" ? DYAD_PARTIALS : TRIAD_PARTIALS;
    const size = mode === "dyad" ? 2 : 3;
    return source.map(makeTemplate).filter((template) => template.offsets.length === size);
  }

  function notesFromTemplate(target, template, shift = 0) {
    return template.offsets.map((offset) => target + offset + shift);
  }

  function allCandidates(target, mode) {
    return templatesFor(mode).flatMap((template) =>
      [-53, 0, 53].map((shift) => ({
        template,
        shift,
        notes: notesFromTemplate(target, template, shift),
      }))
    );
  }

  function randomChord(target, mode) {
    const templates = templatesFor(mode);
    const template = templates[Math.floor(Math.random() * templates.length)];
    return { template, shift: 0, notes: notesFromTemplate(target, template) };
  }

  function parseSlot(value) {
    if (value === "" || value === null || value === undefined) return null;
    const number = Number(value);
    return Number.isFinite(number) ? Math.round(number) : null;
  }

  function completeChord(target, mode, rawSlots) {
    const slots = rawSlots.map(parseSlot);
    const candidates = allCandidates(target, mode);
    const filled = slots.map((value, index) => ({ value, index })).filter((item) => item.value !== null);
    if (filled.length === 0) return { ...randomChord(target, mode), match: "random" };

    const exact = candidates.filter((candidate) => filled.every((item) => candidate.notes[item.index] === item.value));
    const pitchClass = candidates.filter((candidate) =>
      filled.every((item) => moduloStep(candidate.notes[item.index] - item.value) === 0)
    );
    const pool = exact.length ? exact : pitchClass.length ? pitchClass : candidates;
    const match = exact.length ? "exact" : pitchClass.length ? "octave" : "nearest";
    const best = pool
      .map((candidate) => ({ candidate, score: scoreCandidate(candidate, filled) }))
      .sort((a, b) => a.score - b.score)[0].candidate;
    return {
      ...best,
      match,
      notes: best.notes.map((note, index) => (slots[index] === null ? note : slots[index])),
    };
  }

  function scoreCandidate(candidate, filled) {
    const slotCost = filled.reduce((sum, item) => sum + Math.abs(candidate.notes[item.index] - item.value), 0);
    return slotCost + Math.abs(candidate.shift) * 0.2;
  }

  function analyzeChord(target, mode, rawSlots) {
    const slots = rawSlots.map(parseSlot);
    if (slots.some((value) => value === null)) return null;
    const filled = slots.map((value, index) => ({ value, index }));
    return allCandidates(target, mode)
      .map((candidate) => ({ candidate, score: scoreCandidate(candidate, filled) }))
      .sort((a, b) => a.score - b.score)[0].candidate;
  }

  function intervalsFor(notes) {
    const intervals = [];
    for (let i = 0; i < notes.length; i += 1) {
      for (let j = i + 1; j < notes.length; j += 1) {
        intervals.push(Math.abs(notes[j] - notes[i]));
      }
    }
    return intervals;
  }

  function chordText(notes) {
    return notes.join("+");
  }

  function describe(result, target) {
    const intervals = intervalsFor(result.notes).join(", ");
    const offsets = result.template.offsets.join(", ");
    const matchText = {
      random: "随机",
      exact: "已按固定音补全",
      octave: "已按同音级补全",
      nearest: "近似补全",
    }[result.match || "random"];
    return [
      `和弦: ${chordText(result.notes)}`,
      `模板: ${result.template.label}  ->  offsets ${offsets}`,
      `目标: ${target}  /  间距: ${intervals}`,
      matchText,
    ].join("\n");
  }

  return {
    EDO,
    moduloStep,
    templatesFor,
    randomChord,
    completeChord,
    analyzeChord,
    chordText,
    describe,
  };
})();

if (typeof module !== "undefined") {
  module.exports = ChordCore;
}
