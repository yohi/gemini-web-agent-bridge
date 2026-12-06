import { describe, expect, it } from 'vitest';

type DocumentTargetingObservation = {
  status: 'PROVEN' | 'UNPROVEN';
  documentId: string | null;
  source: 'BROWSER_SENDER_METADATA' | 'UNPROVEN';
  domMarkerCount: number;
};

type ManualSendObservation = {
  status: 'PROVEN' | 'BLOCKED' | 'UNPROVEN';
  trustedManualClickCount: number;
  userTurnDelta: number;
  actualBridgeClickAllowed: false;
  bridgePublicationObserved: false;
};

export function probeDocumentTargeting(
  document: Document,
  browserDocumentId?: string
): DocumentTargetingObservation {
  const domMarkerCount = document.querySelectorAll('chat-window').length;
  const validBrowserDocumentId = browserDocumentId?.trim() ?? '';

  return {
    status: validBrowserDocumentId.length > 0 ? 'PROVEN' : 'UNPROVEN',
    documentId: validBrowserDocumentId.length > 0 ? validBrowserDocumentId : null,
    source: validBrowserDocumentId.length > 0 ? 'BROWSER_SENDER_METADATA' : 'UNPROVEN',
    domMarkerCount
  };
}

export function probeManualSendCausality(input: {
  trustedManualClickCount: number;
  clickTargetWasUniqueSendCandidate: boolean;
  clickPrecededUserTurn: boolean;
  userTurnCountBefore: number;
  userTurnCountAfter: number;
}): ManualSendObservation {
  const userTurnDelta = input.userTurnCountAfter - input.userTurnCountBefore;
  const validCounts = Number.isInteger(input.trustedManualClickCount) &&
    Number.isInteger(input.userTurnCountBefore) &&
    Number.isInteger(input.userTurnCountAfter) &&
    input.trustedManualClickCount >= 0 &&
    input.userTurnCountBefore >= 0 &&
    input.userTurnCountAfter >= 0;
  const matched = validCounts &&
    input.trustedManualClickCount === 1 &&
    userTurnDelta === 1 &&
    input.clickTargetWasUniqueSendCandidate &&
    input.clickPrecededUserTurn;

  return {
    status: matched ? 'PROVEN' : validCounts ? 'BLOCKED' : 'UNPROVEN',
    trustedManualClickCount: input.trustedManualClickCount,
    userTurnDelta,
    actualBridgeClickAllowed: false,
    bridgePublicationObserved: false
  };
}

function syntheticDocument(): Document {
  return {
    querySelectorAll: (selector: string) =>
      selector === 'chat-window' ? [{}] : []
  } as unknown as Document;
}

describe('probeDocumentTargeting', () => {
  it('does not infer or generate documentId from DOM-visible information', () => {
    const result = probeDocumentTargeting(syntheticDocument());

    expect(result).toMatchObject({
      status: 'UNPROVEN',
      documentId: null,
      source: 'UNPROVEN'
    });
  });

  it('accepts browser sender metadata only as the documentId source', () => {
    const result = probeDocumentTargeting(syntheticDocument(), 'browser-document-7');

    expect(result).toMatchObject({
      status: 'PROVEN',
      documentId: 'browser-document-7',
      source: 'BROWSER_SENDER_METADATA'
    });
  });
});

describe('probeManualSendCausality', () => {
  it('correlates one trusted manual click with exactly one visible user turn without sending', () => {
    const result = probeManualSendCausality({
      trustedManualClickCount: 1,
      clickTargetWasUniqueSendCandidate: true,
      clickPrecededUserTurn: true,
      userTurnCountBefore: 2,
      userTurnCountAfter: 3
    });

    expect(result).toMatchObject({
      status: 'PROVEN',
      userTurnDelta: 1,
      actualBridgeClickAllowed: false,
      bridgePublicationObserved: false
    });
  });

  it.each([
    ['no trusted click', 0, true, true, 2, 3],
    ['duplicate trusted clicks', 2, true, true, 2, 3],
    ['no visible turn', 1, true, true, 2, 2],
    ['multiple visible turns', 1, true, true, 2, 4],
    ['click on an ambiguous control', 1, false, true, 2, 3],
    ['turn appeared before the click', 1, true, false, 2, 3]
  ])('fails closed for %s', (_label, clicks, uniqueSend, preceded, before, after) => {
    const result = probeManualSendCausality({
      trustedManualClickCount: clicks as number,
      clickTargetWasUniqueSendCandidate: uniqueSend as boolean,
      clickPrecededUserTurn: preceded as boolean,
      userTurnCountBefore: before as number,
      userTurnCountAfter: after as number
    });

    expect(result.status).toBe('BLOCKED');
  });
});
