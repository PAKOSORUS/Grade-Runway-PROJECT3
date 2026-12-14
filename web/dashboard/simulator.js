// Runway Simulator: pure calculation, no DOM and no imports, so
// functions/test/simulator.test.js can load it in Node (same approach as
// web/shared/roles.js).
//
// The main number is the plain (unweighted) mean of the course grades, the same
// way functions/lib/risk.js reads the "grade" variable: a learner is at risk
// when that mean is BELOW the grade threshold, so a mean equal to the threshold
// is already out of risk. The credit-weighted GPA is a supporting number only
// and does not decide anything. The threshold is never fixed here: the caller
// passes what the Backend returned (getLearnerSituation.gradeThreshold.value),
// or null when Admin has not set one.
//
// Courses are treated as one period. A course counts as "known" when it has an
// actual grade or an expected grade picked in the simulator; the rest are
// "remaining". Self-reported data only: it never feeds the official assessment.

// Approved grade scale (0-4.0), highest first.
export const GRADE_SCALE = [
  { label: "A", points: 4 },
  { label: "B+", points: 3.5 },
  { label: "B", points: 3 },
  { label: "C+", points: 2.5 },
  { label: "C", points: 2 },
  { label: "D+", points: 1.5 },
  { label: "D", points: 1 },
  { label: "F", points: 0 },
];

export const MAX_POINTS = GRADE_SCALE[0].points;
const EPS = 1e-9;

export const letterOf = (points) => GRADE_SCALE.find((g) => g.points === points)?.label ?? null;

const round2 = (n) => Math.round(n * 100) / 100;
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

// Lowest grade on the scale that is at least `needed`, or null if none is.
export function lowestGradeAtLeast(needed) {
  const ok = GRADE_SCALE.filter((g) => g.points >= needed - EPS);
  return ok.length ? ok[ok.length - 1] : null;
}

// courses: [{ name, credits, grade, expected }]. grade = actual (null when no
// grade yet); expected = what the student picks for a course with no grade.
// threshold: number, or null/undefined when none is set.
//
// verdict:
//   no-courses       nothing entered
//   no-threshold     Admin has set no grade threshold: nothing to compare with
//   safe             every course has a grade and the mean is out of risk
//   at-risk          every course has a grade and the mean is below the threshold
//   safe-regardless  courses remain, and even all F would leave the mean out of risk
//   can-escape       courses remain; `required` is the mean they must reach
//   cannot-escape    courses remain, but even all A is not enough (required > 4.0)
export function simulate({ courses = [], threshold = null } = {}) {
  const rows = courses.filter((c) => c && isNum(c.credits));
  const effective = (c) => (isNum(c.grade) ? c.grade : isNum(c.expected) ? c.expected : null);

  const known = rows.filter((c) => effective(c) !== null);
  const remaining = rows.length - known.length;
  const sum = known.reduce((a, c) => a + effective(c), 0);
  const credits = known.reduce((a, c) => a + c.credits, 0);

  const mean = known.length ? sum / known.length : null;
  const weightedGpa = known.length && credits > 0 ? known.reduce((a, c) => a + effective(c) * c.credits, 0) / credits : null;

  const out = {
    courseCount: rows.length,
    knownCount: known.length,
    remainingCount: remaining,
    mean: mean === null ? null : round2(mean),
    weightedGpa: weightedGpa === null ? null : round2(weightedGpa),
    threshold: isNum(threshold) ? threshold : null,
    verdict: null,
    required: null,
  };

  if (rows.length === 0) return { ...out, verdict: "no-courses" };
  if (!isNum(threshold)) return { ...out, verdict: "no-threshold" };

  if (remaining === 0) {
    return { ...out, verdict: mean >= threshold - EPS ? "safe" : "at-risk" };
  }

  // Out of risk when (sum of known + sum of remaining) / n >= threshold.
  const needed = (threshold * rows.length - sum) / remaining;
  if (needed <= EPS) return { ...out, verdict: "safe-regardless" };
  if (needed > MAX_POINTS + EPS) return { ...out, verdict: "cannot-escape", required: { average: round2(needed), letter: null } };
  const g = lowestGradeAtLeast(needed);
  return { ...out, verdict: "can-escape", required: { average: round2(needed), letter: g ? g.label : null } };
}
