export type PastAnswer = { question_id: string; is_correct: boolean; answered_at: string };

export function shuffle<T>(items: T[]) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Older questions and multiple choice have 4 choices. True/false has 2.
export const isTrueFalse = (choices: unknown[]) => choices.length === 2;

// New questions first, then ones last answered wrong, then the rest.
// Questions in `avoid` (the quiz being retried) are used only when nothing else is left.
// `limited` caps how many questions from one group, such as true/false, are used.
export function pickQuestions(
  questionIds: string[],
  answers: PastAnswer[],
  size: number,
  avoid: string[] = [],
  limited: { ids: string[]; max: number } = { ids: [], max: 0 },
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
  let limitedUsed = 0;
  const picked = shuffle(questionIds)
    .sort((a, b) => rank(a) - rank(b))
    .filter((id) => !limited.ids.includes(id) || limitedUsed++ < limited.max)
    .slice(0, size);
  return shuffle(picked);
}

const WEAK_SHARE = 0.6;

type ExamAnswer = PastAnswer & { topic_id: string };

// The lowest-scoring topics by saved answers. Untried and perfect topics are never weak.
export function weakestTopics(answers: ExamAnswer[], topicCount: number) {
  const totals = new Map<string, { correct: number; total: number }>();
  for (const { topic_id, is_correct } of answers) {
    const entry = totals.get(topic_id) ?? { correct: 0, total: 0 };
    entry.total++;
    if (is_correct) entry.correct++;
    totals.set(topic_id, entry);
  }
  return [...totals]
    .map(([id, { correct, total }]) => ({ id, accuracy: correct / total }))
    .filter(({ accuracy }) => accuracy < 1)
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, Math.max(2, Math.ceil(topicCount / 3)))
    .map(({ id }) => id);
}

// About 60% from the weakest topics and the rest from the other topics.
// If one side runs out, the other fills the gap.
export function pickExamQuestions(
  questions: { id: string; topic_id: string }[],
  answers: ExamAnswer[],
  size: number,
  avoid: string[] = [],
) {
  const inScope = new Set(questions.map((question) => question.topic_id));
  const weak = new Set(
    weakestTopics(
      answers.filter((answer) => inScope.has(answer.topic_id)),
      inScope.size,
    ),
  );
  const ids = (isWeak: boolean) =>
    questions.filter(({ topic_id }) => weak.has(topic_id) === isWeak).map(({ id }) => id);

  const picked = pickQuestions(ids(true), answers, Math.round(size * WEAK_SHARE), avoid);
  picked.push(...pickQuestions(ids(false), answers, size - picked.length, avoid));
  const left = questions.map(({ id }) => id).filter((id) => !picked.includes(id));
  picked.push(...pickQuestions(left, answers, size - picked.length, avoid));
  return shuffle(picked);
}
