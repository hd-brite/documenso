import { DocumentDistributionMethod } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from './send-rejection-emails.handler';

const { findEnvelope, findRecipient, updateRecipient, ownerSendMail, recipientSendMail } = vi.hoisted(() => ({
  findEnvelope: vi.fn(),
  findRecipient: vi.fn(),
  updateRecipient: vi.fn(),
  ownerSendMail: vi.fn(),
  recipientSendMail: vi.fn(),
}));

vi.mock('@documenso/prisma', () => ({
  prisma: {
    envelope: { findFirstOrThrow: findEnvelope },
    recipient: { findFirstOrThrow: findRecipient, update: updateRecipient },
  },
}));

// The owner notice goes through the internal mailer, the recipient's confirmation through the
// organisation's transport, so the two mocks tell the emails apart.
vi.mock('@documenso/email/mailer', () => ({ mailer: { sendMail: ownerSendMail } }));

vi.mock('../../../server-only/email/get-email-context', () => ({
  getEmailContext: vi.fn(async () => ({
    branding: undefined,
    emailLanguage: 'en',
    senderEmail: { name: 'Brite Sign', address: 'sign@example.invalid' },
    replyToEmail: undefined,
    emailsDisabled: false,
    emailTransport: { sendMail: recipientSendMail },
  })),
}));

vi.mock('../../../client-only/providers/i18n-server', () => ({
  getI18nInstance: vi.fn(async () => ({ _: () => 'subject' })),
}));

vi.mock('../../../utils/render-email-with-i18n', () => ({
  renderEmailWithI18N: vi.fn(async () => 'body'),
}));

vi.mock('@documenso/email/templates/document-rejected', () => ({ default: () => null }));
vi.mock('@documenso/email/templates/document-rejection-confirmed', () => ({ default: () => null }));

const OWNER_EMAIL = 'owner@example.invalid';
const RECIPIENT_EMAIL = 'john@example.invalid';

const envelopeWith = (documentMeta: Record<string, unknown> | null) => ({
  id: 'envelope_1',
  title: 'John Smith (Project 1)',
  teamId: 7,
  user: { id: 1, email: OWNER_EMAIL, name: 'Token Owner' },
  team: { teamEmail: null, name: 'RLN Documents', url: 'rln-documents' },
  documentMeta,
});

const runJob = async () =>
  run({
    payload: { documentId: 1, recipientId: 2 },
    // biome-ignore lint/suspicious/noExplicitAny: only runTask is used by the handler.
    io: { runTask: async (_name: string, task: () => Promise<unknown>) => task() } as any,
  });

const ownerAddresses = () => ownerSendMail.mock.calls.map(([mail]) => mail.to.address);
const recipientAddresses = () => recipientSendMail.mock.calls.map(([mail]) => mail.to.address);

// Brite (SS-216): the owner's "rejected by" notice follows the recipientSigned email setting.
describe('send rejection emails job', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findRecipient.mockResolvedValue({
      id: 2,
      name: 'John Smith',
      email: RECIPIENT_EMAIL,
      rejectionReason: 'Wrong price',
    });
  });

  it('emails the owner and the recipient when no email settings are stored (upstream behavior)', async () => {
    findEnvelope.mockResolvedValue(envelopeWith(null));

    await runJob();

    expect(ownerAddresses()).toEqual([OWNER_EMAIL]);
    expect(recipientAddresses()).toEqual([RECIPIENT_EMAIL]);
  });

  it('emails the owner when recipientSigned is on', async () => {
    findEnvelope.mockResolvedValue(envelopeWith({ emailSettings: { recipientSigned: true } }));

    await runJob();

    expect(ownerAddresses()).toEqual([OWNER_EMAIL]);
  });

  it('does not email the owner when recipientSigned is off, and still confirms to the recipient', async () => {
    findEnvelope.mockResolvedValue(
      envelopeWith({
        emailSettings: {
          recipientSigningRequest: true,
          recipientSigned: false,
          ownerDocumentCompleted: false,
          ownerRecipientExpired: false,
          ownerDocumentCreated: false,
        },
      }),
    );

    await runJob();

    expect(ownerSendMail).not.toHaveBeenCalled();
    expect(recipientAddresses()).toEqual([RECIPIENT_EMAIL]);
    expect(updateRecipient).toHaveBeenCalledTimes(1);
  });

  it('keeps emailing the owner when only the other owner settings are off', async () => {
    findEnvelope.mockResolvedValue(
      envelopeWith({ emailSettings: { ownerDocumentCompleted: false, ownerRecipientExpired: false } }),
    );

    await runJob();

    expect(ownerAddresses()).toEqual([OWNER_EMAIL]);
  });

  it('sends nothing when the signing request email is off (unchanged)', async () => {
    findEnvelope.mockResolvedValue(envelopeWith({ emailSettings: { recipientSigningRequest: false } }));

    await runJob();

    expect(ownerSendMail).not.toHaveBeenCalled();
    expect(recipientSendMail).not.toHaveBeenCalled();
  });

  it('sends nothing when the envelope has no email distribution (unchanged)', async () => {
    findEnvelope.mockResolvedValue(envelopeWith({ distributionMethod: DocumentDistributionMethod.NONE }));

    await runJob();

    expect(ownerSendMail).not.toHaveBeenCalled();
    expect(recipientSendMail).not.toHaveBeenCalled();
  });
});
