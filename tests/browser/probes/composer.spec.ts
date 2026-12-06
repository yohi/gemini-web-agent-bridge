import { describe, expect, it } from 'vitest';

type ComposerObservation = {
  status: 'PROVEN' | 'BLOCKED' | 'UNPROVEN';
  composerStatus: 'PROVEN' | 'BLOCKED';
  strictMatchCount: number;
  contenteditableCount: number;
  composer: Element | null;
  sendCandidates: number;
  sendControlStatus: 'PROVEN' | 'BLOCKED' | 'UNPROVEN';
  stopCandidates: number;
  actionTaken: false;
  reason: string;
};

export function probeComposerSendControl(_document: Document): ComposerObservation {
  const strictMatches = [..._document.querySelectorAll(
    'rich-textarea [role="textbox"][contenteditable="true"]'
  )];
  const editableElements = [..._document.querySelectorAll('[contenteditable="true"]')];
  const buttons = [..._document.querySelectorAll('button')];
  const isCandidate = (button: Element, label: 'send' | 'stop'): boolean => {
    const accessibleLabel = [
      button.getAttribute('aria-label'),
      button.getAttribute('title'),
      button.textContent
    ].filter((value): value is string => value !== null).join(' ').trim().toLowerCase();
    return new RegExp(`\\b${label}\\b`, 'u').test(accessibleLabel);
  };
  const sendCandidates = buttons.filter(button => isCandidate(button, 'send')).length;
  const stopCandidates = buttons.filter(button => isCandidate(button, 'stop')).length;
  const unique = strictMatches.length === 1 && editableElements.length === 2;
  const sendControlStatus = sendCandidates === 1
    ? 'PROVEN'
    : sendCandidates > 1
      ? 'BLOCKED'
      : 'UNPROVEN';
  const composerStatus = unique ? 'PROVEN' : 'BLOCKED';
  const status = composerStatus === 'BLOCKED' || sendControlStatus === 'BLOCKED'
    ? 'BLOCKED'
    : sendControlStatus === 'UNPROVEN'
      ? 'UNPROVEN'
      : 'PROVEN';

  return {
    status,
    composerStatus,
    strictMatchCount: strictMatches.length,
    contenteditableCount: editableElements.length,
    composer: unique ? strictMatches[0] ?? null : null,
    sendCandidates,
    sendControlStatus,
    stopCandidates,
    actionTaken: false,
    reason: !unique
      ? 'COMPOSER_ABSENT_AMBIGUOUS_OR_DOM_DRIFT'
      : sendControlStatus === 'BLOCKED'
        ? 'SEND_CONTROL_AMBIGUOUS'
        : sendControlStatus === 'UNPROVEN'
          ? 'SEND_CONTROL_UNPROVEN'
          : 'COMPOSER_AND_SEND_CONTROL_UNIQUE'
  };
}

function element(
  tagName: string,
  attributes: Record<string, string> = {},
  textContent = ''
): Element {
  return {
    tagName: tagName.toUpperCase(),
    textContent,
    getAttribute: (name: string) => attributes[name] ?? null
  } as unknown as Element;
}

function syntheticDocument(elements: Element[]): Document {
  return {
    querySelectorAll: (selector: string) => {
      if (selector === '[contenteditable="true"]') {
        return elements.filter(candidate => candidate.getAttribute('contenteditable') === 'true');
      }
      if (selector === 'rich-textarea [role="textbox"][contenteditable="true"]') {
        return elements.filter(candidate =>
          candidate.getAttribute('inside-rich-textarea') === 'true' &&
          candidate.getAttribute('role') === 'textbox' &&
          candidate.getAttribute('contenteditable') === 'true'
        );
      }
      if (selector === 'button') return elements.filter(candidate => candidate.tagName === 'BUTTON');
      return [];
    }
  } as unknown as Document;
}

describe('probeComposerSendControl', () => {
  it('accepts exactly one strict composer and observes Send/Stop without acting', () => {
    const composer = element('div', {
      'inside-rich-textarea': 'true',
      role: 'textbox',
      contenteditable: 'true'
    });
    const legacyEditable = element('div', { contenteditable: 'true' });
    const send = element('button', { 'aria-label': 'Send' });
    const stop = element('button', { 'aria-label': 'Stop' });

    const result = probeComposerSendControl(
      syntheticDocument([composer, legacyEditable, send, stop])
    );

    expect(result).toMatchObject({
      status: 'PROVEN',
      strictMatchCount: 1,
      contenteditableCount: 2,
      composer,
      sendCandidates: 1,
      sendControlStatus: 'PROVEN',
      stopCandidates: 1
    });
  });

  it.each([
    ['composer absent', []],
    ['multiple strict composers', [
      element('div', {
        'inside-rich-textarea': 'true',
        role: 'textbox',
        contenteditable: 'true'
      }),
      element('div', {
        'inside-rich-textarea': 'true',
        role: 'textbox',
        contenteditable: 'true'
      })
    ]],
    ['DOM drift with an unexpected extra editor', [
      element('div', {
        'inside-rich-textarea': 'true',
        role: 'textbox',
        contenteditable: 'true'
      }),
      element('div', { contenteditable: 'true' }),
      element('div', { contenteditable: 'true' })
    ]]
  ])('fails closed for %s', (_label, candidates) => {
    const result = probeComposerSendControl(
      syntheticDocument(candidates as Element[])
    );

    expect(result.status).toBe('BLOCKED');
    expect(result.composer).toBeNull();
  });

  it('blocks an ambiguous duplicate Send candidate', () => {
    const composer = element('div', {
      'inside-rich-textarea': 'true',
      role: 'textbox',
      contenteditable: 'true'
    });
    const result = probeComposerSendControl(syntheticDocument([
      composer,
      element('div', { contenteditable: 'true' }),
      element('button', { 'aria-label': 'Send' }),
      element('button', { title: 'Send' })
    ]));

    expect(result.status).toBe('BLOCKED');
    expect(result.composerStatus).toBe('PROVEN');
    expect(result.sendControlStatus).toBe('BLOCKED');
  });

  it('does not mark the aggregate PROVEN when no Send candidate is observable', () => {
    const result = probeComposerSendControl(syntheticDocument([
      element('div', {
        'inside-rich-textarea': 'true',
        role: 'textbox',
        contenteditable: 'true'
      }),
      element('div', { contenteditable: 'true' })
    ]));

    expect(result.composerStatus).toBe('PROVEN');
    expect(result.sendControlStatus).toBe('UNPROVEN');
    expect(result.status).toBe('UNPROVEN');
  });
});
