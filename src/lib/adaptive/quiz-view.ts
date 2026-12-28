/** Answer keys are returned only by the graded submission endpoint. */
export function publicQuiz<T extends { questions: Array<{ correctAnswer: string; explanation: string }> }>(quiz: T) {
  return { ...quiz, questions: quiz.questions.map(question => ({ ...question, correctAnswer: undefined, explanation: undefined })) };
}
