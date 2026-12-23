export const FISH_NAME_MAX_LENGTH = 30;

/** The name someone typed, or a numbered one when they left the field empty. */
export function fishName(typed: string | undefined, existingFishCount: number): string {
  return typed?.trim() || `Fish ${existingFishCount + 1}`;
}
