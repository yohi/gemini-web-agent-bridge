import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

type ConversationObservation = {
  status: 'PROVEN' | 'BLOCKED' | 'UNPROVEN';
  chatWindowCount: number;
  scrollerCount: number;
  userQueryCount: number;
  assistantResponseCount: number;
  order: string[];
  commonScroller: boolean;
  conversationIdentity: 'UNPROVEN';
  turnCausality: 'UNPROVEN';
  reason: string;
};

export function probeConversationEvidence(document: Document): ConversationObservation {
  const chatWindowCount = document.querySelectorAll('chat-window').length;
  const scrollers = [...document.querySelectorAll('infinite-scroller')];
  const scrollerCount = scrollers.length;
  const users = [...document.querySelectorAll('user-query')];
  const assistants = [...document.querySelectorAll('model-response')];
  const messages = [...document.querySelectorAll('user-query, model-response')];
  const order = messages.map(message =>
    message.tagName.toLowerCase() === 'user-query' ? 'user-query' : 'model-response'
  );
  const commonScroller = scrollers.length === 1 &&
    messages.length > 0 &&
    messages.every(message => scrollers[0]?.contains(message) === true);
  const alternating = order.length > 0 &&
    order.every((role, index) => role === (index % 2 === 0 ? 'user-query' : 'model-response'));
  const hasConversationStructure =
    chatWindowCount === 1 &&
    scrollerCount === 1 &&
    users.length > 0 &&
    (users.length === assistants.length || users.length === assistants.length + 1) &&
    messages.length === users.length + assistants.length &&
    commonScroller &&
    alternating;
  const hasCurrentUserAtEnd = order.at(-1) === 'user-query';

  return {
    status: hasConversationStructure
      ? (hasCurrentUserAtEnd ? 'UNPROVEN' : 'PROVEN')
      : 'BLOCKED',
    chatWindowCount,
    scrollerCount,
    userQueryCount: users.length,
    assistantResponseCount: assistants.length,
    order,
    commonScroller,
    conversationIdentity: 'UNPROVEN',
    turnCausality: 'UNPROVEN',
    reason: !hasConversationStructure
      ? 'CONTAINER_ORDER_OR_SCROLLER_AMBIGUOUS'
      : hasCurrentUserAtEnd
        ? 'LATEST_TURN_ATTRIBUTION_UNPROVEN'
        : 'STRUCTURE_ONLY_NOT_TURN_IDENTITY'
  };
}

function element(tagName: string, parentElement: Element | null = null): Element {
  return {
    tagName: tagName.toUpperCase(),
    parentElement
  } as unknown as Element;
}

function syntheticDocument(
  order: Array<'user-query' | 'model-response'>,
  chatWindows = 1,
  scrollers = 1,
  scrollerMismatchAt = -1
): Document {
  const scroller = {
    contains: (node: Node) =>
      (node as unknown as { parentElement: Element | null }).parentElement === scroller
  } as unknown as Element;
  const otherParent = element('other-container');
  const nodes = order.map((role, index) =>
    element(role, index === scrollerMismatchAt ? otherParent : scroller)
  );
  const users = nodes.filter(node => node.tagName.toLowerCase() === 'user-query');
  const assistants = nodes.filter(node => node.tagName.toLowerCase() === 'model-response');
  return {
    querySelectorAll: (selector: string) => {
      if (selector === 'chat-window') return Array.from({ length: chatWindows }, () => element('chat-window'));
      if (selector === 'infinite-scroller') return Array.from({ length: scrollers }, () => scroller);
      if (selector === 'user-query') return users;
      if (selector === 'model-response') return assistants;
      if (selector === 'user-query, model-response') return nodes;
      return [];
    }
  } as unknown as Document;
}

describe('probeConversationEvidence', () => {
  it('reports structure and order but never promotes DOM order to identity or causality', () => {
    const result = probeConversationEvidence(syntheticDocument([
      'user-query', 'model-response',
      'user-query', 'model-response',
      'user-query', 'model-response'
    ]));

    expect(result).toMatchObject({
      status: 'PROVEN',
      chatWindowCount: 1,
      scrollerCount: 1,
      userQueryCount: 3,
      assistantResponseCount: 3,
      order: ['user-query', 'model-response', 'user-query', 'model-response', 'user-query', 'model-response'],
      commonScroller: true,
      conversationIdentity: 'UNPROVEN',
      turnCausality: 'UNPROVEN'
    });
  });

  it.each([
    ['missing conversation container', syntheticDocument(['user-query', 'model-response'], 0)],
    ['multiple scrollers', syntheticDocument(['user-query', 'model-response'], 1, 2)],
    ['ambiguous message order', syntheticDocument(['user-query', 'model-response', 'model-response'])],
    ['message outside observed scroller', syntheticDocument(['user-query', 'model-response'], 1, 1, 0)]
  ])('blocks %s', (_label, document) => {
    expect(probeConversationEvidence(document as Document).status).toBe('BLOCKED');
  });

  it('does not identify an old assistant response as the current turn', () => {
    const result = probeConversationEvidence(
      syntheticDocument(['user-query', 'model-response', 'user-query'])
    );

    expect(result.status).toBe('UNPROVEN');
    expect(result.turnCausality).toBe('UNPROVEN');
  });
});

describe('synthetic DOM fixture contract', () => {
  it('keeps all required refusal and unproven cases in the versioned schema', () => {
    const schema = JSON.parse(readFileSync(
      new URL('../../fixtures/dom-observation-schema.json', import.meta.url),
      'utf8'
    )) as {
      properties?: {
        evidenceSource?: { const?: string };
        actualBridgeClickAllowed?: { const?: boolean };
        manualSend?: {
          properties?: {
            status?: { enum?: string[] };
            evidenceSource?: { const?: string };
          };
        };
        syntheticCases?: {
          default?: Array<{ case: string; expected: string }>;
        };
      };
    };
    const cases = schema.properties?.syntheticCases?.default ?? [];
    const caseNames = cases.map(item => item.case);

    expect(schema.properties?.evidenceSource?.const).toBe('SYNTHETIC_FIXTURE');
    expect(schema.properties?.actualBridgeClickAllowed?.const).toBe(false);
    expect(schema.properties?.manualSend?.properties?.status?.enum).toEqual([
      'BLOCKED',
      'UNPROVEN'
    ]);
    expect(schema.properties?.manualSend?.properties?.evidenceSource?.const)
      .toBe('SYNTHETIC_FIXTURE');
    expect(caseNames).toEqual(expect.arrayContaining([
      'multiple-composers',
      'composer-absent',
      'ambiguous-user-assistant-order',
      'old-assistant-response',
      'response-generation-in-progress',
      'stop-gone-while-busy-remains',
      'code-block-appears-mid-generation',
      'explanation-mixed-with-tool-call',
      'language-marker-missing',
      'conversation-identity-missing',
      'browser-document-id-missing',
      'unexpected-dom-drift'
    ]));
  });
});
