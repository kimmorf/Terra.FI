import { describe, expect, it, vi, beforeEach } from 'vitest';

const HOLDER_ADDRESS = 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh';
const ISSUER_ADDRESS = 'rN7n7otQDd6FczFgLdSqtcsAUxDkw6fzRH';
const MPT_ID = 'B'.repeat(64);
const PAYMENT_TX_HASH = 'A'.repeat(64);

function makeRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/mpt/mint', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as any;
}

async function loadRoute(prisma: any, xrplRequest = vi.fn()) {
  const mintMPTToHolder = vi.fn().mockResolvedValue('mint_tx_hash');
  const isHolderAuthorized = vi.fn().mockResolvedValue(true);
  const authorizeMPTHolder = vi.fn();

  vi.doMock('@/lib/prisma', () => ({
    getPrismaClient: () => prisma,
  }));
  vi.doMock('@/lib/utils/crypto', () => ({
    decryptSecret: () => 'snStoredIssuerSeed',
  }));
  vi.doMock('@/lib/xrpl/mpt-helpers', () => ({
    mintMPTToHolder,
    isHolderAuthorized,
    authorizeMPTHolder,
  }));
  vi.doMock('@/lib/xrpl/pool', () => ({
    xrplPool: {
      getClient: vi.fn().mockResolvedValue({
        request: xrplRequest,
      }),
    },
  }));

  const route = await import('@/app/api/mpt/mint/route');
  return { POST: route.POST, mintMPTToHolder };
}

describe('POST /api/mpt/mint payment verification', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    delete process.env.XRPL_TREASURY_ADDRESS;
    delete process.env.MPT_MINT_XRP_PER_TOKEN;
  });

  it('rejects stored issuer minting without a payment hash', async () => {
    const prisma = {
      serviceWallet: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'wallet_1',
          type: 'ISSUER',
          address: ISSUER_ADDRESS,
          seedEncrypted: 'encrypted',
          network: 'testnet',
        }),
      },
    };
    const { POST, mintMPTToHolder } = await loadRoute(prisma);

    const response = await POST(makeRequest({
      issuerAddress: ISSUER_ADDRESS,
      holderAddress: HOLDER_ADDRESS,
      mptokenIssuanceID: MPT_ID,
      amount: '100',
      network: 'testnet',
    }));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: expect.stringContaining('paymentTxHash é obrigatório'),
    });
    expect(mintMPTToHolder).not.toHaveBeenCalled();
  });

  it('records the payment hash before minting with stored issuer credentials', async () => {
    const purchaseCreate = vi.fn().mockResolvedValue({ id: 'purchase_1' });
    const purchaseUpdate = vi.fn().mockResolvedValue({});
    const prisma = {
      serviceWallet: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'wallet_1',
          type: 'ISSUER',
          address: ISSUER_ADDRESS,
          seedEncrypted: 'encrypted',
          network: 'testnet',
        }),
      },
      purchase: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: purchaseCreate,
        update: purchaseUpdate,
      },
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: 'user_1', walletAddress: HOLDER_ADDRESS }),
      },
      mPTIssuance: {
        findFirst: vi.fn().mockResolvedValue({ symbol: 'LAND' }),
      },
    };
    const xrplRequest = vi.fn().mockResolvedValue({
      result: {
        validated: true,
        tx_json: {
          TransactionType: 'Payment',
          Account: HOLDER_ADDRESS,
          Destination: ISSUER_ADDRESS,
          Amount: '40000000',
        },
        meta: {
          TransactionResult: 'tesSUCCESS',
          delivered_amount: '40000000',
        },
      },
    });
    const { POST, mintMPTToHolder } = await loadRoute(prisma, xrplRequest);

    const response = await POST(makeRequest({
      issuerAddress: ISSUER_ADDRESS,
      holderAddress: HOLDER_ADDRESS,
      mptokenIssuanceID: MPT_ID,
      amount: '100',
      paymentTxHash: PAYMENT_TX_HASH,
      network: 'testnet',
    }));

    expect(response.status).toBe(200);
    expect(xrplRequest).toHaveBeenCalledWith({
      command: 'tx',
      transaction: PAYMENT_TX_HASH,
    });
    expect(purchaseCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        purchaseId: `mint_${PAYMENT_TX_HASH}`,
        fundsTxHash: PAYMENT_TX_HASH,
        status: 'FUNDS_CONFIRMED',
      }),
    });
    expect(mintMPTToHolder).toHaveBeenCalledWith(expect.objectContaining({
      issuerAddress: ISSUER_ADDRESS,
      holderAddress: HOLDER_ADDRESS,
      amount: '100',
    }));
    expect(purchaseUpdate).toHaveBeenCalledWith({
      where: { id: 'purchase_1' },
      data: {
        mptTxHash: 'mint_tx_hash',
        status: 'COMPLETED',
      },
    });
    expect(purchaseCreate.mock.invocationCallOrder[0]).toBeLessThan(
      mintMPTToHolder.mock.invocationCallOrder[0],
    );
  });
});
