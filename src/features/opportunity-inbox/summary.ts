import type { InboxOpportunity, InboxSummary } from './types';

/** Counts for the Caixa header. Client-safe: the Caixa recounts after each persisted decision. */
export function summarizeInbox(opportunities: InboxOpportunity[]): InboxSummary {
  return opportunities.reduce(
    (summary, opportunity) => ({
      compatible: summary.compatible + 1,
      new: summary.new + Number(opportunity.isNew),
      saved: summary.saved + Number(opportunity.decision === 'saved'),
      excellent: summary.excellent + Number(opportunity.priority === 'excellent'),
    }),
    { compatible: 0, new: 0, saved: 0, excellent: 0 },
  );
}
