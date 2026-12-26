'use client';

import { useRouter } from 'next/navigation';
import type { ComponentProps } from 'react';

import { AiAnalysisCard } from './ai-analysis-card';

/** The analysis on the job page: a new one unlocks the résumé below, so the page is refreshed. */
export function OpportunityAnalysis(
  props: Omit<ComponentProps<typeof AiAnalysisCard>, 'onAnalyzed'>,
) {
  const router = useRouter();
  return <AiAnalysisCard {...props} onAnalyzed={() => router.refresh()} />;
}
