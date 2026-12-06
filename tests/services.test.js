import test from "node:test";
import assert from "node:assert/strict";

import { calcFare, getAllFares, getCurrentSurge } from "../src/services/fareService.js";
import {
  DRIVER_FLAG_THRESHOLD,
  RIDER_FLAG_THRESHOLD,
  checkDriverRatingTrigger,
  checkRiderRatingTrigger,
  computeAverageRating,
  getRatingMeta,
} from "../src/services/ratingService.js";

test("fareService applies surge rules deterministically by hour", () => {
  const offPeak = new Date(2026, 10, 15, 13, 0, 0);
  const morningRush = new Date(2026, 10, 15, 8, 30, 0);
  const eveningPeak = new Date(2026, 10, 15, 18, 0, 0);
  const lateNight = new Date(2026, 10, 15, 2, 0, 0);

  assert.equal(getCurrentSurge(offPeak), null);
  assert.equal(getCurrentSurge(morningRush).multiplier, 1.3);
  assert.equal(getCurrentSurge(eveningPeak).multiplier, 1.5);
  assert.equal(getCurrentSurge(lateNight).multiplier, 1.2);

  const baseTrip = calcFare("Economy", 10, 20, offPeak);
  // Economy: 100 + 10*45 + 20*3 = 610
  assert.equal(baseTrip.baseFare, 610);
  assert.equal(baseTrip.finalFare, 610);
  assert.equal(baseTrip.surgeApplied, false);

  const peakTrip = calcFare("Economy", 10, 20, eveningPeak);
  assert.equal(peakTrip.finalFare, Math.round(610 * 1.5));
  assert.equal(peakTrip.surgeApplied, true);
  assert.equal(peakTrip.surgeLabel, "Evening Peak");
});

test("fareService guards NaN, negative values, and unknown ride types", () => {
  const offPeak = new Date(2026, 10, 15, 14, 0, 0);
  const res = calcFare("UnknownTier", undefined, -10, offPeak);
  assert.equal(res.id, "Economy");
  assert.equal(res.baseFare, 100);
  assert.equal(res.finalFare, 100);
  assert.equal(res.eta, "~0 min");

  const all = getAllFares(5, 10, offPeak);
  assert.equal(all.length, 3);
  assert.deepEqual(
    all.map((f) => f.id),
    ["Economy", "Premium", "Bike"],
  );
});

test("ratingService triggers and average computation handle edge cases", () => {
  assert.equal(checkDriverRatingTrigger(DRIVER_FLAG_THRESHOLD - 0.1).isFlagged, true);
  assert.equal(checkDriverRatingTrigger(DRIVER_FLAG_THRESHOLD).isFlagged, false);
  assert.equal(checkDriverRatingTrigger(NaN).isFlagged, true);
  assert.equal(checkDriverRatingTrigger(NaN).delta, "-3.50");

  assert.equal(checkRiderRatingTrigger(RIDER_FLAG_THRESHOLD - 0.01).isFlagged, true);
  assert.equal(checkRiderRatingTrigger(RIDER_FLAG_THRESHOLD).isFlagged, false);

  assert.equal(computeAverageRating([]), 0);
  assert.equal(
    computeAverageRating([{ score: 5 }, { score: 4 }, { score: "bad" }, { score: null }]),
    4.5,
  );

  assert.equal(getRatingMeta(4.9).label, "Exceptional");
  assert.equal(getRatingMeta(3.5).label, "Good");
  assert.equal(getRatingMeta(2.1).label, "Poor");
});
