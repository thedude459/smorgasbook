/**
 * Asks a model to think only a little before it answers. Thinking is most of
 * what reading a card costs, and more of it read no amount better (decision
 * 12). Some models cannot be told, and refuse the question for it: they are
 * asked once more without.
 *
 * @param ask - sends the question, with what to add to it
 */
export async function withLittleThinking<Setting extends object, Answer>(
  setting: Setting,
  ask: (setting: Setting | Record<string, never>) => Promise<Answer>,
): Promise<Answer> {
  try {
    return await ask(setting);
  } catch (error) {
    const { status } = (error ?? {}) as { status?: unknown };
    if (status !== 400 && status !== 422) throw error;
    return ask({});
  }
}
