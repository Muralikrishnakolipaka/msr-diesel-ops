export const TWO_STEP_GRACE_DAYS = 15;

export interface TwoStepState {
  twoStepEnabled: boolean;
  /** Set once: when a skip was chosen, or when set-up was completed. */
  twoStepDueAt: Date | null;
}

export const canSkipTwoStep = (user: TwoStepState) => !user.twoStepEnabled && user.twoStepDueAt === null;

export const twoStepRequiredNow = (user: TwoStepState, now = new Date()) =>
  !user.twoStepEnabled && (user.twoStepDueAt === null || user.twoStepDueAt <= now);
