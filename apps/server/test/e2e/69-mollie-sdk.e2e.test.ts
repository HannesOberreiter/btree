import type { FastifyReply, FastifyRequest } from 'fastify';
import { ResponseValidationError } from 'mollie-api-typescript/models/errors';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  clientOptions: vi.fn(),
  create: vi.fn(),
  get: vi.fn(),
  createInvoice: vi.fn(),
}));

vi.mock('mollie-api-typescript', () => ({
  Client: class {
    payments = { create: mocks.create, get: mocks.get };

    constructor(options: unknown) {
      mocks.clientOptions(options);
    }
  },
}));

vi.mock('../../src/api/adapters/foxyoffice.adapter.js', () => ({
  createInvoice: mocks.createInvoice,
}));

import {
  createOrder,
  getPayment,
} from '../../src/api/adapters/mollie.adapter.js';
import ExternalController from '../../src/api/controllers/external.controller.js';
import ServiceController from '../../src/api/controllers/service.controller.js';
import { KyselyServer } from '../../src/servers/kysely.server.js';

const db = KyselyServer.getInstance().db;
const reply = {} as FastifyReply;
let companyId: number;
let beeId: number;
let paymentId: string;
let initialPaid: Date | null;

function webhookRequest(id: string) {
  return {
    body: { id },
    log: { info: vi.fn() },
  } as unknown as FastifyRequest;
}

function payment(status: string) {
  return {
    id: paymentId,
    status,
    statusReason: null,
    amount: { currency: 'EUR', value: '100.00' },
    metadata: {
      user_id: companyId,
      bee_id: beeId,
      quantity: 2,
      server: 'eu',
    },
  };
}

function responseValidationError() {
  return new ResponseValidationError('Response validation failed', {
    response: new Response('{}', { status: 200 }),
    request: new Request(`https://api.mollie.com/v2/payments/${paymentId}`),
    body: '{}',
    cause: new Error('Invalid payment'),
    rawValue: {},
    rawMessage: 'Response validation failed',
  });
}

beforeEach(async () => {
  mocks.create.mockReset();
  mocks.get.mockReset();
  mocks.createInvoice.mockReset();
  paymentId = `tr_test_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;

  const company = await db
    .insertInto('companies')
    .values({ name: 'Mollie SDK' })
    .executeTakeFirstOrThrow();
  companyId = Number(company.insertId);
  initialPaid = (
    await db
      .selectFrom('companies')
      .select('paid')
      .where('id', '=', companyId)
      .executeTakeFirstOrThrow()
  ).paid;
  const bee = await db
    .insertInto('bees')
    .values({ email: `${paymentId}@example.com`, lang: 'en' })
    .executeTakeFirstOrThrow();
  beeId = Number(bee.insertId);
});

afterEach(async () => {
  await db.deleteFrom('payments').where('user_id', '=', companyId).execute();
  await db.deleteFrom('companies').where('id', '=', companyId).execute();
  await db.deleteFrom('bees').where('id', '=', beeId).execute();
});

describe('Mollie SDK migration', () => {
  it('creates a payment with the new request and response shapes', async () => {
    const checkoutUrl = 'https://www.mollie.com/checkout/test';
    mocks.create.mockResolvedValue({
      id: paymentId,
      links: { checkout: { href: checkoutUrl, type: 'text/html' } },
    });
    const req = {
      body: { amount: 50, quantity: 2 },
      session: { user: { user_id: companyId, bee_id: beeId } },
    } as unknown as FastifyRequest;

    await expect(
      ServiceController.mollieCreateOrder(req, reply),
    ).resolves.toEqual({ url: checkoutUrl, id: paymentId });

    expect(mocks.clientOptions).toHaveBeenCalledWith({
      security: { apiKey: expect.any(String) },
    });
    expect(mocks.create).toHaveBeenCalledExactlyOnceWith({
      paymentRequest: {
        amount: { currency: 'EUR', value: '100.00' },
        description: 'b.tree Beekeeping Application Premium',
        redirectUrl: expect.stringContaining('&mollie=true'),
        cancelUrl: expect.stringContaining('&cancel=true'),
        webhookUrl: expect.stringContaining('/api/v1/external/mollie/webhook'),
        metadata: {
          user_id: companyId,
          bee_id: beeId,
          quantity: 2,
          server: expect.any(String),
        },
      },
    });
  });

  it('maps payment creation response validation failures to 502', async () => {
    mocks.create.mockRejectedValue(responseValidationError());

    await expect(createOrder(companyId, beeId, 50, 2)).rejects.toMatchObject({
      statusCode: 502,
      message: 'Mollie returned an invalid response',
      cause: expect.any(ResponseValidationError),
    });
  });

  it('maps payment lookup response validation failures to 502', async () => {
    mocks.get.mockRejectedValue(responseValidationError());

    await expect(getPayment(paymentId)).rejects.toMatchObject({
      statusCode: 502,
      message: 'Mollie returned an invalid response',
      cause: expect.any(ResponseValidationError),
    });
    expect(mocks.get).toHaveBeenCalledExactlyOnceWith({ paymentId });
  });

  it('grants premium for a paid webhook', async () => {
    mocks.get.mockResolvedValue(payment('paid'));

    await expect(
      ExternalController.mollieWebhook(webhookRequest(paymentId), reply),
    ).resolves.toEqual({});

    const company = await db
      .selectFrom('companies')
      .select('paid')
      .where('id', '=', companyId)
      .executeTakeFirstOrThrow();
    const storedPayment = await db
      .selectFrom('payments')
      .select(['provider_id', 'months', 'amount'])
      .where('user_id', '=', companyId)
      .executeTakeFirstOrThrow();
    expect(company.paid).not.toEqual(initialPaid);
    expect(storedPayment).toEqual({
      provider_id: paymentId,
      months: 24,
      amount: '100.00',
    });
    expect(mocks.get).toHaveBeenCalledExactlyOnceWith({ paymentId });
    expect(mocks.createInvoice).toHaveBeenCalledExactlyOnceWith(
      `${paymentId}@example.com`,
      100,
      2,
      'Mollie',
      'en',
    );
  });

  it('does not grant premium for a canceled webhook', async () => {
    mocks.get.mockResolvedValue(payment('canceled'));

    await expect(
      ExternalController.mollieWebhook(webhookRequest(paymentId), reply),
    ).resolves.toEqual({});

    const company = await db
      .selectFrom('companies')
      .select('paid')
      .where('id', '=', companyId)
      .executeTakeFirstOrThrow();
    const storedPayments = await db
      .selectFrom('payments')
      .select('id')
      .where('user_id', '=', companyId)
      .execute();
    expect(company.paid).toEqual(initialPaid);
    expect(storedPayments).toEqual([]);
    expect(mocks.createInvoice).not.toHaveBeenCalled();
  });
});
