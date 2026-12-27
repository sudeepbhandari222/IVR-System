/**
 * lib/priority.js
 * ------------------------------------------------------------
 * Explainable Smart Priority Engine for Nagar Sathi.
 * Ranks civic complaints automatically based on:
 *   - Issue category urgency (Emergency > Water > Drainage > Road > Light > Waste)
 *   - Number of citizens who reported the exact same problem (`reportCount`)
 *   - Reopened status boost (+15)
 * Resolved/closed cases receive a score of 0 so active urgent issues stay on top.
 */

const CATEGORY_BASE_SCORES = {
  Emergency: 55,
  'Water Supply': 35,
  Drainage: 30,
  Road: 28,
  Streetlight: 20,
  Waste: 18,
  'Social security': 24,
  'Birth registration': 22,
  Callback: 20,
};

const RESOLVED_STATUSES = new Set(['Closed', 'Completed', 'Contacted']);

/**
 * calculatePriorityScore(caseItem)
 * Purpose: Computes a transparent urgency score from 0 to 100.
 */
export function calculatePriorityScore(caseItem) {
  if (!caseItem || RESOLVED_STATUSES.has(caseItem.status)) {
    return 0;
  }

  const baseWeight = CATEGORY_BASE_SCORES[caseItem.type] ?? 15;
  const reports = Math.max(1, Number(caseItem.reportCount) || 1);
  const demandBoost = Math.min(45, (reports - 1) * 18);
  const reopenBoost = caseItem.status === 'Reopened' ? 15 : 0;

  return Math.min(100, baseWeight + demandBoost + reopenBoost);
}

/**
 * getPriorityTier(caseItem)
 * Purpose: Maps a case's report count & urgency score to a clear badge label.
 */
export function getPriorityTier(caseItem) {
  if (!caseItem || RESOLVED_STATUSES.has(caseItem.status)) {
    return 'Normal';
  }
  const score = calculatePriorityScore(caseItem);
  const reports = Math.max(1, Number(caseItem.reportCount) || 1);

  if (score >= 70 || reports >= 3) return 'Critical';
  if (score >= 45 || reports >= 2) return 'High';
  if (score >= 25) return 'Medium';
  return 'Normal';
}

/**
 * sortCasesByPriority(cases)
 * Purpose: Returns a sorted copy placing the highest-priority, most-reported
 *   open complaints at the very top of the Officer Desk and Live Web Mirror.
 */
export function sortCasesByPriority(cases = []) {
  return [...cases].sort((a, b) => {
    const scoreDiff = calculatePriorityScore(b) - calculatePriorityScore(a);
    if (scoreDiff !== 0) return scoreDiff;

    const countDiff = (Number(b.reportCount) || 1) - (Number(a.reportCount) || 1);
    if (countDiff !== 0) return countDiff;

    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return timeB - timeA;
  });
}
