import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import Decimal from 'decimal.js';
import { getPrismaClient } from '@/lib/prisma';
import { decryptSecret } from '@/lib/utils/crypto';
import { mintMPTToHolder } from '@/lib/xrpl/mpt-helpers';
import { xrplPool, type XRPLNetwork } from '@/lib/xrpl/pool';

const DEFAULT_TREASURY_ADDRESS = 'rN7n7otQDd6FczFgLdSqtcsAUxDkw6fzRH';
const XRP_PER_MPT_TOKEN = new Decimal(process.env.MPT_MINT_XRP_PER_TOKEN || '0.4');

const MintSchema = z.object({
    // Identificação da carteira emissora
    walletId: z.string().optional(),
    issuerAddress: z.string().startsWith('r').optional(),
    issuerSeed: z.string().optional(),

    // Destinatário
    holderAddress: z.string().startsWith('r').min(25),

    // Token
    mptokenIssuanceID: z.string().regex(/^[A-F0-9]{48,64}$/i, 'MPTokenIssuanceID deve ter 48 ou 64 caracteres hex'),

    // Quantidade
    amount: z.string().regex(/^[0-9]+(\.[0-9]+)?$/, 'Amount deve ser um número válido'),
    paymentTxHash: z.string().regex(/^[A-F0-9]{64}$/i, 'paymentTxHash deve ser um hash XRPL de 64 caracteres hex').optional(),

    // Configurações opcionais
    memo: z.string().optional(),
    network: z.enum(['testnet', 'devnet', 'mainnet']).default('testnet'),
});

function dropsToBigInt(value: string): bigint {
    if (!/^\d+$/.test(value)) {
        throw new Error('Pagamento precisa ser em XRP nativo');
    }
    return BigInt(value);
}

function requiredDropsForMint(amount: string): bigint {
    const tokenAmount = new Decimal(amount);
    if (!tokenAmount.isFinite() || tokenAmount.lte(0)) {
        throw new Error('amount inválido');
    }
    return BigInt(tokenAmount.times(XRP_PER_MPT_TOKEN).times(1_000_000).ceil().toFixed(0));
}

async function verifyPaymentForStoredIssuer(params: {
    paymentTxHash: string;
    holderAddress: string;
    amount: string;
    network: XRPLNetwork;
}) {
    const treasuryAddress = process.env.XRPL_TREASURY_ADDRESS || DEFAULT_TREASURY_ADDRESS;
    const client = await xrplPool.getClient(params.network);
    const response = await client.request({
        command: 'tx',
        transaction: params.paymentTxHash,
    });

    const result = response.result as any;
    const tx = result.tx_json || result;
    const meta = result.meta || {};
    const engineResult = meta.TransactionResult || result.engine_result;

    if (!result.validated || engineResult !== 'tesSUCCESS') {
        throw new Error('Pagamento XRPL ainda não foi validado com sucesso');
    }

    if (tx.TransactionType !== 'Payment') {
        throw new Error('Hash informado não é de uma transação Payment');
    }

    if (tx.Account !== params.holderAddress) {
        throw new Error('Pagamento não foi enviado pela carteira do holder');
    }

    if (tx.Destination !== treasuryAddress) {
        throw new Error('Pagamento não foi enviado para a tesouraria esperada');
    }

    const deliveredAmount = meta.delivered_amount ?? tx.Amount;
    const paidDrops = dropsToBigInt(String(deliveredAmount));
    const requiredDrops = requiredDropsForMint(params.amount);

    if (paidDrops < requiredDrops) {
        throw new Error('Valor pago é insuficiente para a quantidade solicitada');
    }

    return {
        paidDrops: paidDrops.toString(),
        requiredDrops: requiredDrops.toString(),
        treasuryAddress,
    };
}

/**
 * API Route para mintar MPT diretamente para um holder (investidor)
 * 
 * POST /api/mpt/mint
 * 
 * Este endpoint permite criar tokens sob demanda diretamente na carteira
 * do investidor quando ele realiza uma compra. Não é necessário ter tokens
 * "em estoque" - eles são criados no momento da transação.
 * 
 * Body:
 * {
 *   walletId?: string,           // ID da carteira de serviço (alternativa)
 *   issuerAddress?: string,      // Endereço do issuer
 *   issuerSeed?: string,         // Seed do issuer
 *   holderAddress: string,       // Endereço do investidor
 *   mptokenIssuanceID: string,   // ID do MPT (64 chars hex)
 *   amount: string,              // Quantidade a mintar
 *   memo?: string,               // Memo opcional
 *   network?: string             // testnet | devnet | mainnet
 * }
 * 
 * Resposta:
 * {
 *   success: true,
 *   txHash: string,
 *   issuer: string,
 *   holder: string,
 *   amount: string,
 *   mptokenIssuanceID: string
 * }
 */
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const validated = MintSchema.parse(body);

        const {
            walletId,
            issuerAddress: rawIssuerAddress,
            issuerSeed: rawIssuerSeed,
            holderAddress,
            mptokenIssuanceID,
            amount,
            paymentTxHash,
            memo,
            network: rawNetwork,
        } = validated;

        const prisma = getPrismaClient();

        let issuerAddress = rawIssuerAddress;
        let issuerSeed = rawIssuerSeed;
        let network: XRPLNetwork = rawNetwork;
        let usingStoredIssuerCredentials = false;

        // Se walletId foi fornecido, buscar credenciais do banco
        if (walletId) {
            if (!prisma) {
                return NextResponse.json(
                    { error: 'DATABASE_URL não configurada. Configure o banco para usar walletId.' },
                    { status: 503 }
                );
            }

            const wallet = await prisma.serviceWallet.findUnique({
                where: { id: walletId }
            });

            if (!wallet) {
                return NextResponse.json(
                    { error: 'Carteira não encontrada' },
                    { status: 404 }
                );
            }

            // Verificar se a carteira é do tipo ISSUER
            if (wallet.type !== 'ISSUER') {
                return NextResponse.json(
                    { error: `Carteira do tipo ${wallet.type} não pode mintar tokens. Use uma carteira ISSUER.` },
                    { status: 400 }
                );
            }

            issuerAddress = wallet.address;
            issuerSeed = decryptSecret(wallet.seedEncrypted);
            network = wallet.network as XRPLNetwork;
            usingStoredIssuerCredentials = true;
        } else if (issuerAddress && !issuerSeed) {
            // Se walletId não foi fornecido, mas temos o issuerAddress, tentar encontrar a carteira
            if (!prisma) {
                return NextResponse.json(
                    { error: 'DATABASE_URL não configurada. Configure o banco para usar walletId.' },
                    { status: 503 }
                );
            }

            const wallet = await prisma.serviceWallet.findFirst({
                where: {
                    address: issuerAddress,
                    type: 'ISSUER'
                }
            });

            if (wallet) {
                console.log(`[API MPT Mint] Carteira encontrada para o issuer ${issuerAddress}`);
                issuerSeed = decryptSecret(wallet.seedEncrypted);
                network = wallet.network as XRPLNetwork;
                usingStoredIssuerCredentials = true;
            } else {
                console.warn(`[API MPT Mint] Carteira não encontrada para o issuer ${issuerAddress} e seed não fornecida via API.`);
                // Não falha aqui, pois pode ser que a seed tenha sido passada no request (embora o check abaixo vá falhar se não tiver)
            }
        }

        // Validar que temos as credenciais necessárias
        if (!issuerAddress || !issuerSeed) {
            return NextResponse.json(
                { error: 'issuerAddress e issuerSeed são obrigatórios (ou forneça walletId)' },
                { status: 400 }
            );
        }

        console.log('[API MPT Mint] Iniciando mint...');
        console.log('[API MPT Mint] Issuer:', issuerAddress);
        console.log('[API MPT Mint] Holder:', holderAddress);
        console.log('[API MPT Mint] MPT ID:', mptokenIssuanceID);
        console.log('[API MPT Mint] Amount:', amount);
        console.log('[API MPT Mint] Network:', network);

        let paymentVerification: Awaited<ReturnType<typeof verifyPaymentForStoredIssuer>> | null = null;
        if (usingStoredIssuerCredentials) {
            if (!paymentTxHash) {
                return NextResponse.json(
                    { error: 'paymentTxHash é obrigatório para mintar usando uma carteira emissora armazenada' },
                    { status: 400 }
                );
            }

            try {
                paymentVerification = await verifyPaymentForStoredIssuer({
                    paymentTxHash,
                    holderAddress,
                    amount,
                    network,
                });
            } catch (paymentError: any) {
                return NextResponse.json(
                    { error: paymentError.message || 'Pagamento inválido para mintagem' },
                    { status: 400 }
                );
            }
        }

        // Validar se o destino já está autorizado. 
        // Se for uma carteira de serviço nossa, podemos autorizar automaticamente.
        try {
            const { isHolderAuthorized, authorizeMPTHolder } = await import('@/lib/xrpl/mpt-helpers');
            const isAuthorized = await isHolderAuthorized(holderAddress, mptokenIssuanceID, network);

            if (!isAuthorized && prisma) {
                // Tentar encontrar se o destino é uma carteira nossa
                const toWallet = await prisma.serviceWallet.findFirst({
                    where: { address: holderAddress }
                });

                if (toWallet) {
                    console.log(`[API MPT Mint] Auto-autorizando carteira de serviço destino: ${holderAddress}`);
                    await authorizeMPTHolder({
                        holderAddress: holderAddress,
                        holderSeed: decryptSecret(toWallet.seedEncrypted),
                        mptokenIssuanceID,
                        network
                    });
                }
            }
        } catch (authError: any) {
            console.warn('[API MPT Mint] Falha ao verificar/auto-autorizar:', authError.message);
            // Continuamos, pois o mintMPTToHolder tentará de qualquer forma e dará o erro tecNO_AUTH se necessário
        }

        let purchaseRecordId: string | null = null;
        let purchaseUser: any = null;
        let mptIssuance: any = null;

        if (prisma && paymentTxHash) {
            try {
                const existingPurchase = await prisma.purchase.findUnique({
                    where: { fundsTxHash: paymentTxHash }
                });

                if (existingPurchase) {
                    return NextResponse.json(
                        { error: 'paymentTxHash já foi usado em outra mintagem' },
                        { status: 409 }
                    );
                }

                purchaseUser = await prisma.user.findUnique({
                    where: { walletAddress: holderAddress }
                });

                if (!purchaseUser) {
                    purchaseUser = await prisma.user.create({
                        data: {
                            name: `Holder ${holderAddress.slice(0, 8)}`,
                            walletAddress: holderAddress,
                            email: null,
                        }
                    });
                }

                mptIssuance = await prisma.mPTIssuance.findFirst({
                    where: { xrplIssuanceId: mptokenIssuanceID }
                });

                const purchase = await prisma.purchase.create({
                    data: {
                        purchaseId: `mint_${paymentTxHash}`,
                        userId: purchaseUser.id,
                        projectId: null,
                        amount: parseFloat(amount),
                        currency: 'MPT',
                        mptCurrency: mptokenIssuanceID,
                        mptAmount: amount,
                        mptIssuer: issuerAddress,
                        fundsTxHash: paymentTxHash,
                        status: 'FUNDS_CONFIRMED',
                        metadata: {
                            network,
                            memo,
                            issuanceId: mptokenIssuanceID,
                            type: 'direct_mint',
                            payment: paymentVerification,
                            symbol: mptIssuance?.symbol,
                        }
                    }
                });
                purchaseRecordId = purchase.id;
            } catch (dbError: any) {
                if (dbError?.code === 'P2002') {
                    return NextResponse.json(
                        { error: 'paymentTxHash já foi usado em outra mintagem' },
                        { status: 409 }
                    );
                }
                throw dbError;
            }
        }

        // Executar mint
        let txHash: string;
        try {
            txHash = await mintMPTToHolder({
                issuerAddress,
                issuerSeed,
                holderAddress,
                mptokenIssuanceID,
                amount,
                memo,
                network,
            });
        } catch (mintError: any) {
            if (prisma && purchaseRecordId) {
                await prisma.purchase.update({
                    where: { id: purchaseRecordId },
                    data: {
                        status: 'COMPENSATION_REQUIRED',
                        lastError: mintError.message || 'Falha ao mintar MPT',
                    }
                });
            }
            throw mintError;
        }

        // Registrar a transação no banco de dados para o portfólio do usuário
        if (prisma && purchaseRecordId) {
            await prisma.purchase.update({
                where: { id: purchaseRecordId },
                data: {
                    mptTxHash: txHash,
                    status: 'COMPLETED',
                }
            });
            console.log(`[API MPT Mint] Registro de compra atualizado para ${purchaseRecordId}`);
        } else if (prisma) {
            try {
                // Tentar encontrar o usuário pelo holderAddress
                let user = await prisma.user.findUnique({
                    where: { walletAddress: holderAddress }
                });

                // Se não existe, podemos criar um "shadow user" para rastrear o portfólio
                if (!user) {
                    user = await prisma.user.create({
                        data: {
                            name: `Holder ${holderAddress.slice(0, 8)}`,
                            walletAddress: holderAddress,
                            email: null,
                        }
                    });
                }

                // Tentar encontrar se este MPT pertence a um projeto (opcional)
                const mptIssuance = await prisma.mPTIssuance.findFirst({
                    where: { xrplIssuanceId: mptokenIssuanceID }
                });

                // Criar registro de compra
                await prisma.purchase.create({
                    data: {
                        purchaseId: `mint_${txHash.slice(0, 16)}`,
                        userId: user.id,
                        projectId: null, // Pode ser expandido se houver mapeamento MPT <-> Project
                        amount: parseFloat(amount),
                        currency: 'MPT',
                        mptCurrency: mptokenIssuanceID,
                        mptAmount: amount,
                        mptIssuer: issuerAddress,
                        mptTxHash: txHash,
                        status: 'COMPLETED',
                        metadata: {
                            network,
                            memo,
                            issuanceId: mptokenIssuanceID,
                            type: 'direct_mint'
                        }
                    }
                });
                console.log(`[API MPT Mint] Registro de compra criado para o usuário ${user.id}`);
            } catch (dbError: any) {
                console.error('[API MPT Mint] Erro ao registrar compra no banco:', dbError.message);
                // Não falha a requisição principal se o log falhar, mas avisamos no console
            }
        }

        return NextResponse.json({
            success: true,
            txHash,
            issuer: issuerAddress,
            holder: holderAddress,
            amount: amount,
            mptokenIssuanceID,
            network,
        });

    } catch (error: any) {
        console.error('[API MPT Mint] Erro:', error);

        if (error instanceof z.ZodError) {
            return NextResponse.json(
                {
                    error: 'Dados inválidos',
                    details: error.issues.map(i => `${i.path.join('.')}: ${i.message}`)
                },
                { status: 400 }
            );
        }

        return NextResponse.json(
            {
                error: error.message || 'Erro ao mintar MPT',
                details: process.env.NODE_ENV === 'development' ? error.stack : undefined,
            },
            { status: 500 }
        );
    }
}
