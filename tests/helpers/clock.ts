import { LiteSVM } from "litesvm";

export function getTimestamp(
  svm: LiteSVM
): bigint {
  return svm.getClock().unixTimestamp;
}

export function setTimestamp(
  svm: LiteSVM,
  timestamp: bigint
) {
  const clock = svm.getClock();

  clock.unixTimestamp = timestamp;

  svm.setClock(clock);
}

export function advanceTime(
  svm: LiteSVM,
  seconds: bigint
) {
  if (seconds < 0n) {
    throw new Error(
      "Cannot advance time by a negative duration"
    );
  }

  const currentTimestamp = getTimestamp(svm);

  setTimestamp(
    svm,
    currentTimestamp + seconds
  );
}