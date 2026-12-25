import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  userFindUnique: vi.fn(),
  serviceWalletFindUnique: vi.fn(),
  serviceWalletFindFirst: vi.fn(),
  mptIssuanceFindFirst: vi.fn(),
  purchaseCreate: vi.fn(),
  decryptSecret: vi.fn(),
  mintMPTToHolder: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: mocks.getSession,
    },
  },
}));

vi.mock('@/lib/prisma', () => ({
  getPrismaClient: () => ({
    user: {
      findUnique: mocks.userFindUnique,
    },
    serviceWallet: {
      findUnique: mocks.serviceWalletFindUnique,
      findFirst: mocks.serviceWalletFindFirst,
    },
    mPTIssuance: {
      findFirst: mocks.mptIssuanceFindFirst,
    },
    purchase: {
      create: mocks.purchaseCreate,
    },
  }),
}));

vi.mock('@/lib/utils/crypto', () => ({
  decryptSecret: mocks.decryptSecret,
}));

vi.mock('@/lib/xrpl/mpt-helpers', () => ({
  isHolderAuthorized: vi.fn(async () => true),
  authorizeMPTHolder: vi.fn(),
  mintMPTToHolder: mocks.mintMPTToHolder,
}));

import { POST } from '@/app/api/mpt/mint/route';

const HOLDER_ADDRESS = 'rHolderAddress123456789012345';
const OTHER_ADDRESS = 'rOtherAddress1234567890123456';
const MPT_ID = 'A'.repeat(64);

function mintRequest(overrides: Record<string, unknown> = {}) {
  return new Request('http://localhost/api/mpt/mint', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      walletId: 'issuer-wallet-id',
      holderAddress: HOLDER_ADDRESS,
      mptokenIssuanceID: MPT_ID,
      amount: '10',
      ...overrides,
    }),
  }) as any;
}

describe('POST /api/mpt/mint authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.decryptSecret.mockReturnValue('sIssuerSeed');
    mocks.mintMPTToHolder.mockResolvedValue('ABCDEF1234567890ABCDEF1234567890');
    mocks.serviceWalletFindUnique.mockResolvedValue({
      id: 'issuer-wallet-id',
      type: 'ISSUER',
      address: 'rIssuerAddress123456789012345',
      seedEncrypted: 'encrypted-seed',
      network: 'testnet',
    });
    mocks.mptIssuanceFindFirst.mockResolvedValue(null);
    mocks.purchaseCreate.mockResolvedValue({ id: 'purchase-db-id' });
  });

  it('recusa chamadas sem sessão antes de buscar seed de carteira de serviço', async () => {
    mocks.getSession.mockResolvedValue(null);

    const response = await POST(mintRequest());

    expect(response.status).toBe(401);
    expect(mocks.serviceWalletFindUnique).not.toHaveBeenCalled();
    expect(mocks.decryptSecret).not.toHaveBeenCalled();
    expect(mocks.mintMPTToHolder).not.toHaveBeenCalled();
  });

  it('recusa mint para carteira diferente da carteira vinculada ao usuário', async () => {
    mocks.getSession.mockResolvedValue({ user: { id: 'user-1' } });
    mocks.userFindUnique.mockResolvedValue({
      id: 'user-1',
      walletAddress: OTHER_ADDRESS,
    });

    const response = await POST(mintRequest());

    expect(response.status).toBe(403);
    expect(mocks.serviceWalletFindUnique).not.toHaveBeenCalled();
    expect(mocks.decryptSecret).not.toHaveBeenCalled();
    expect(mocks.mintMPTToHolder).not.toHaveBeenCalled();
  });

  it('permite mint somente para a carteira do usuário autenticado e registra no usuário da sessão', async () => {
    mocks.getSession.mockResolvedValue({ user: { id: 'user-1' } });
    mocks.userFindUnique.mockResolvedValue({
      id: 'user-1',
      walletAddress: HOLDER_ADDRESS,
    });

    const response = await POST(mintRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(mocks.mintMPTToHolder).toHaveBeenCalledWith(
      expect.objectContaining({
        holderAddress: HOLDER_ADDRESS,
        mptokenIssuanceID: MPT_ID,
        amount: '10',
      }),
    );
    expect(mocks.purchaseCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-1',
          status: 'COMPLETED',
        }),
      }),
    );
  });
});
