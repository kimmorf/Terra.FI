import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getPrismaClient: vi.fn(),
  prisma: {
    user: {
      findUnique: vi.fn(),
    },
    investment: {
      findMany: vi.fn(),
    },
    purchase: {
      findMany: vi.fn(),
    },
    mPTIssuance: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: mocks.getSession,
    },
  },
}));

vi.mock('@/lib/prisma', () => ({
  getPrismaClient: mocks.getPrismaClient,
}));

import { GET } from '@/app/api/investor/portfolio/route';

function makeRequest(url: string): Request {
  return new Request(url, {
    headers: {
      cookie: 'better-auth.session_token=test',
    },
  });
}

describe('GET /api/investor/portfolio', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getPrismaClient.mockReturnValue(mocks.prisma);
    mocks.prisma.investment.findMany.mockResolvedValue([]);
    mocks.prisma.purchase.findMany.mockResolvedValue([]);
    mocks.prisma.mPTIssuance.findMany.mockResolvedValue([]);
  });

  it('rejeita consulta por walletAddress sem sessão autenticada', async () => {
    mocks.getSession.mockResolvedValue(null);

    const response = await GET(
      makeRequest('http://localhost/api/investor/portfolio?walletAddress=rVictimWallet') as any,
    );

    expect(response.status).toBe(401);
    expect(mocks.prisma.user.findUnique).not.toHaveBeenCalled();
    expect(mocks.prisma.investment.findMany).not.toHaveBeenCalled();
    expect(mocks.prisma.purchase.findMany).not.toHaveBeenCalled();
  });

  it('usa sempre o usuário da sessão, mesmo com walletAddress de outra carteira na query', async () => {
    mocks.getSession.mockResolvedValue({
      user: {
        id: 'user-session',
      },
    });
    mocks.prisma.investment.findMany.mockResolvedValue([
      {
        id: 'investment-1',
        amount: 250,
        createdAt: new Date('2026-12-24T10:00:00.000Z'),
        status: 'confirmed',
        txHash: 'tx-1',
        projectId: 'project-1',
        project: {
          name: 'Projeto Seguro',
          type: 'LAND',
          purpose: 'Lastro imobiliário',
        },
      },
    ]);

    const response = await GET(
      makeRequest('http://localhost/api/investor/portfolio?walletAddress=rOtherWallet') as any,
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.prisma.investment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: 'user-session',
          status: 'confirmed',
        },
      }),
    );
    expect(mocks.prisma.user.findUnique).not.toHaveBeenCalled();
    expect(body.portfolio).toHaveLength(1);
    expect(body.summary.totalAmountBRL).toBe(250);
  });
});
