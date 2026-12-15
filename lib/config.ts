export const PASS_SCORE = 70; // 70 counts as a pass
export const WEEKLY_QUIZ_SIZE = 5;
export const MAX_TRUE_FALSE_PER_WEEKLY_QUIZ = 2;
export const EXAM_QUIZ_SIZE = 15;
export const EXAM_MODE_DAYS = 7; // exam mode starts this many days before the exam
export const MISSED_AFTER_HOURS = 3;
export const MIN_MINUTES_BETWEEN_QUIZZES = 45;
export const SNOOZE_MINUTES = 30;
export const MAX_MATERIAL_CHARS = 40000;
export const MIN_MATERIAL_CHARS = 300;
export const TOPICS_PER_MATERIAL = 4;
export const MULTIPLE_CHOICE_PER_TOPIC = 6;
export const TRUE_FALSE_PER_TOPIC = 2;
export const MAX_FILE_BYTES = 20 * 1024 * 1024; // matches the storage bucket limit

// Used only while GEMINI_MODEL is too busy to answer.
export const GEMINI_BACKUP_MODEL = "gemini-3.1-flash-lite";

export const AI_LIMIT_MESSAGE =
  "EZFocus has hit its free AI limit for now. Your saved quizzes still work.";
