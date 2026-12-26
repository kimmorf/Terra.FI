import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({
  getPrismaClient: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}));

import { GET } from '@/app/api/investor/portfolio/route';
import { getPrismaClient } from '@/lib/prisma';
import { auth } from '@/lib/auth';

function makeRequest(url: string) {
  return new Request(url, {
    headers: {
      cookie: 'better-auth.session_token=test',
    },
  }) as any;
}

function createPrismaMock() {
  return {
    user: {
      findUnique: vi.fn(),
    },
    investment: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    purchase: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    mPTIssuance: {
      findMany: vi.fn().mockResolvedValue([]),
    },
  };
}

describe('GET /api/investor/portfolio', () => {
  const mockedGetPrismaClient = vi.mocked(getPrismaClient);
  const mockedGetSession = vi.mocked(auth.api.getSession);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejeita walletAddress anônimo sem consultar portfólio de outro usuário', async () => {
    const prisma = createPrismaMock();
    mockedGetPrismaClient.mockReturnValue(prisma as any);
    mockedGetSession.mockResolvedValue(null as any);

    const response = await GET(
      makeRequest('http://localhost/api/investor/portfolio?walletAddress=rVictimWallet'),
    );

    expect(response.status).toBe(401);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.investment.findMany).not.toHaveBeenCalled();
    expect(prisma.purchase.findMany).not.toHaveBeenCalled();
  });

  it('usa sempre o usuário da sessão mesmo quando walletAddress é informado', async () => {
    const prisma = createPrismaMock();
    mockedGetPrismaClient.mockReturnValue(prisma as any);
    mockedGetSession.mockResolvedValue({ user: { id: 'session-user-id' } } as any);

    const response = await GET(
      makeRequest('http://localhost/api/investor/portfolio?walletAddress=rOtherWallet'),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      success: true,
      portfolio: [],
      summary: {
        totalInvestments: 0,
        totalAmountBRL: 0,
      },
    });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.investment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'session-user-id' }),
      }),
    );
    expect(prisma.purchase.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'session-user-id' }),
      }),
    );
  });
});
