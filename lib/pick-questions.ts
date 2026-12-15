export type PastAnswer = { question_id: string; is_correct: boolean; answered_at: string };

function shuffle<T>(items: T[]) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// New questions first, then ones last answered wrong, then the rest.
// Questions in `avoid` (the quiz being retried) are used only when nothing else is left.
export function pickQuestions(
  questionIds: string[],
  answers: PastAnswer[],
  size: number,
  avoid: string[] = [],
) {
  const latest = new Map<string, PastAnswer>();
  for (const answer of answers) {
    const previous = latest.get(answer.question_id);
    if (!previous || answer.answered_at > previous.answered_at) {
      latest.set(answer.question_id, answer);
    }
  }
  const rank = (id: string) => {
    const answer = latest.get(id);
    return (avoid.includes(id) ? 3 : 0) + (!answer ? 0 : answer.is_correct ? 2 : 1);
  };
  const picked = shuffle(questionIds)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, size);
  return shuffle(picked);
}
