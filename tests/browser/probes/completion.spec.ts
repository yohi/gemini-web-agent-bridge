import { describe, expect, it } from 'vitest';

type AssistantTransitionObservation = {
  status: 'PROVEN' | 'BLOCKED' | 'UNPROVEN';
  state: 'ACTIVE' | 'FINALIZING' | 'UNPROVEN';
  previousAssistantCount: number;
  assistantCount: number;
  newAssistantCount: number;
  pendingResponseCount: number;
  stopCandidateCount: number;
  ariaBusyCount: number;
  codeBlockCount: number;
  normalCompletion: false;
  terminalReason: 'UNPROVEN';
};

type ProtocolSurfaceEvidence = {
  status: 'UNPROVEN' | 'BLOCKED';
  markerFound: boolean;
  explanationMixedWithCall: boolean;
};

export function assessProtocolSurface(input: {
  markerFound: boolean;
  explanationMixedWithCall: boolean;
}): ProtocolSurfaceEvidence {
  return {
    status: input.explanationMixedWithCall ? 'BLOCKED' : 'UNPROVEN',
    markerFound: input.markerFound,
    explanationMixedWithCall: input.explanationMixedWithCall
  };
}

export function probeAssistantTransition(
  document: Document,
  previousAssistantCount: number
): AssistantTransitionObservation {
  const assistantCount = document.querySelectorAll('model-response').length;
  const pendingResponseCount = document.querySelectorAll('pending-response').length;
  const stopCandidateCount = [...document.querySelectorAll('button')].filter(button => {
    const accessibleLabel = [
      button.getAttribute('aria-label'),
      button.getAttribute('title'),
      button.textContent
    ].filter((value): value is string => value !== null).join(' ').trim().toLowerCase();
    return /\bstop\b/u.test(accessibleLabel);
  }).length;
  const ariaBusyCount = document.querySelectorAll('[aria-busy="true"]').length;
  const codeBlockCount = document.querySelectorAll('code-block').length;
  const newAssistantCount = assistantCount - previousAssistantCount;
  const ambiguousTransition = newAssistantCount < 0 || newAssistantCount > 1;
  const activeEvidence = pendingResponseCount > 0 || stopCandidateCount > 0 || ariaBusyCount > 0;
  const state = ambiguousTransition
    ? 'UNPROVEN'
    : activeEvidence
      ? 'ACTIVE'
      : newAssistantCount === 1
        ? 'FINALIZING'
        : 'UNPROVEN';

  return {
    status: ambiguousTransition ? 'BLOCKED' : state === 'UNPROVEN' ? 'UNPROVEN' : 'PROVEN',
    state,
    previousAssistantCount,
    assistantCount,
    newAssistantCount,
    pendingResponseCount,
    stopCandidateCount,
    ariaBusyCount,
    codeBlockCount,
    normalCompletion: false,
    terminalReason: 'UNPROVEN'
  };
}

function syntheticDocument(state: {
  assistantCount: number;
  pendingCount?: number;
  stopCount?: number;
  busyCount?: number;
  codeBlockCount?: number;
}): Document {
  return {
    querySelectorAll: (selector: string) => {
      const counts: Record<string, number> = {
        'model-response': state.assistantCount,
        'pending-response': state.pendingCount ?? 0,
        '[aria-busy="true"]': state.busyCount ?? 0,
        'code-block': state.codeBlockCount ?? 0
      };
      if (selector === 'button') {
        return Array.from(
          { length: state.stopCount ?? 0 },
          () => ({ getAttribute: () => 'Stop', textContent: '' })
        );
      }
      return Array.from({ length: counts[selector] ?? 0 }, () => ({}));
    }
  } as unknown as Document;
}

describe('probeAssistantTransition', () => {
  it('observes active-to-finalizing evidence without declaring successful completion', () => {
    const result = probeAssistantTransition(
      syntheticDocument({ assistantCount: 4 }),
      3
    );

    expect(result).toMatchObject({
      status: 'PROVEN',
      state: 'FINALIZING',
      newAssistantCount: 1,
      normalCompletion: false,
      terminalReason: 'UNPROVEN'
    });
  });

  it('stays ACTIVE when the Stop candidate disappears while aria-busy remains', () => {
    const result = probeAssistantTransition(
      syntheticDocument({ assistantCount: 4, busyCount: 1 }),
      3
    );

    expect(result.state).toBe('ACTIVE');
    expect(result.normalCompletion).toBe(false);
  });

  it('does not treat a code block appearing mid-generation as completion', () => {
    const result = probeAssistantTransition(
      syntheticDocument({ assistantCount: 4, pendingCount: 1, stopCount: 1, busyCount: 1, codeBlockCount: 1 }),
      3
    );

    expect(result.state).toBe('ACTIVE');
    expect(result.codeBlockCount).toBe(1);
    expect(result.normalCompletion).toBe(false);
  });

  it('leaves refusal, failure, stop, and regeneration terminal distinctions unproven', () => {
    const result = probeAssistantTransition(
      syntheticDocument({ assistantCount: 5 }),
      3
    );

    expect(result.status).toBe('BLOCKED');
    expect(result.state).toBe('UNPROVEN');
    expect(result.terminalReason).toBe('UNPROVEN');
  });

  it('does not infer a completed transition from an unchanged assistant count', () => {
    const result = probeAssistantTransition(
      syntheticDocument({ assistantCount: 3 }),
      3
    );

    expect(result.status).toBe('UNPROVEN');
    expect(result.normalCompletion).toBe(false);
  });
});

describe('protocol surface evidence remains non-authoritative', () => {
  it('does not promote a missing language marker to a valid tool call', () => {
    expect(assessProtocolSurface({
      markerFound: false,
      explanationMixedWithCall: false
    })).toMatchObject({ status: 'UNPROVEN', markerFound: false });
  });

  it('rejects explanatory prose mixed with a tool-call-shaped block', () => {
    expect(assessProtocolSurface({
      markerFound: false,
      explanationMixedWithCall: true
    })).toMatchObject({
      status: 'BLOCKED',
      markerFound: false,
      explanationMixedWithCall: true
    });
  });
});
