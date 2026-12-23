'use client';

import { useState, useEffect, useCallback, useRef, FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  Wallet,
  Shield,
  Download,
  MousePointerClick,
  CheckCircle2,
  Sparkles,
  Building2,
  TrendingUp,
  Coins,
  Zap,
  Mountain,
  Hammer,
  DollarSign,
  Lock,
  ArrowRight,
  Plus,
  X,
  LogOut,
  Copy,
  Check,
  AlertCircle,
  Info,
  FileText,
  Upload,
  KeyRound,
  ExternalLink,
  Layers,
  RefreshCw,
  Send,
  History,
  Briefcase,
  Clock,
  LayoutGrid,
  ArrowUpRight
} from 'lucide-react';
import Link from 'next/link';
import { ThemeToggle } from '@/components/ThemeToggle';
import { BackgroundParticles } from '@/components/BackgroundParticles';
import { InvestmentCard } from '@/components/InvestmentCard';
import { WalletSelector } from '@/components/WalletSelector';
import { useSession } from '@/lib/auth-client';
import { useCrossmarkContext } from '@/lib/crossmark/CrossmarkProvider';
import {
  buildMPTokenIssuanceTransaction,
  signAndSubmitTransaction,
  extractTransactionHash,
} from '@/lib/crossmark/transactions';
import type { MPTokenMetadata } from '@/lib/crossmark/types';
import { registerIssuance } from '@/lib/elysia-client';
import { getAccountMPTokens, getXRPBalance } from '@/lib/xrpl/account';
import { TOKEN_CONFIG } from '@/lib/tokens/presets';

interface AdminProject {
  id: string;
  name: string;
  type: string;
  description?: string;
  purpose: string;
  example?: string;
  minAmount: number;
  maxAmount?: number;
  totalAmount: number;
  targetAmount: number;
  status: string;
}

interface InvestorServiceWallet {
  id: string;
  label: string;
  address: string;
  network: 'testnet' | 'devnet' | 'mainnet';
  type: string;
}

const typeIcons = {
  LAND: Mountain,
  BUILD: Hammer,
  REV: DollarSign,
  COL: Lock,
};

const typeColors = {
  LAND: 'from-green-400 to-green-600 dark:from-green-500 dark:to-green-700',
  BUILD: 'from-orange-400 to-orange-600 dark:from-orange-500 dark:to-orange-700',
  REV: 'from-yellow-400 to-yellow-600 dark:from-yellow-500 dark:to-yellow-700',
  COL: 'from-purple-400 to-purple-600 dark:from-purple-500 dark:to-purple-700',
};

export default function Home() {
  const { data: session, isPending: isSessionPending } = useSession();
  const {
    isInstalled,
    isConnected,
    isLoading: isWalletLoading,
    account,
    error: crossmarkError,
    connect,
    disconnect,
    refreshAccount,
  } = useCrossmarkContext();

  const [selectedRole, setSelectedRole] =
    useState<'investidor' | 'administrador'>('investidor');
  const [investorTab, setInvestorTab] = useState<'investments' | 'my-tokens' | 'available-tokens'>('available-tokens');
  const [adminProjects, setAdminProjects] = useState<AdminProject[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    type: 'LAND',
    description: '',
    purpose: '',
    example: '',
    minAmount: '',
    maxAmount: '',
    targetAmount: '',
  });
  const [mptokens, setMptokens] = useState<any[]>([]);
  const [noTokensDismissed, setNoTokensDismissed] = useState(false);
  const [xrpBalance, setXrpBalance] = useState<number | null>(null);
  const [loadingTokens, setLoadingTokens] = useState(false);
  const [tokensError, setTokensError] = useState<string | null>(null);
  const [hasLoadedTokens, setHasLoadedTokens] = useState(false);
  const [availableTokens, setAvailableTokens] = useState<any[]>([]);
  const [loadingAvailableTokens, setLoadingAvailableTokens] = useState(false);
  const [copied, setCopied] = useState(false);
  const [issuingProjectId, setIssuingProjectId] = useState<string | null>(null);
  const [issuanceSuccess, setIssuanceSuccess] = useState<string | null>(null);
  const [issuanceError, setIssuanceError] = useState<string | null>(null);
  const [investmentProjects, setInvestmentProjects] = useState<any[]>([]);
  const [loadingInvestments, setLoadingInvestments] = useState(false);
  const [portfolioItems, setPortfolioItems] = useState<any[]>([]);
  const [loadingPortfolio, setLoadingPortfolio] = useState(false);
  const [adminInvestments, setAdminInvestments] = useState<any[]>([]);
  const [loadingAdminInvestments, setLoadingAdminInvestments] = useState(false);
  const [adminTab, setAdminTab] = useState<'projects' | 'investments' | 'mpts'>('projects');
  const [mptIssuances, setMptIssuances] = useState<any[]>([]);
  const [loadingMptIssuances, setLoadingMptIssuances] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedProjectForUpload, setSelectedProjectForUpload] = useState<string | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadDescription, setUploadDescription] = useState('');
  const [serviceWallet, setServiceWallet] = useState<InvestorServiceWallet | null>(null);
  const [loadingServiceWallet, setLoadingServiceWallet] = useState(true);

  const refreshServiceWallet = useCallback(async () => {
    setLoadingServiceWallet(true);
    try {
      // Buscar walletId do localStorage
      const walletId = typeof window !== 'undefined'
        ? localStorage.getItem('admin:selectedWalletId')
        : null;

      if (!walletId) {
        setServiceWallet(null);
        setLoadingServiceWallet(false);
        return;
      }

      const response = await fetch(`/api/investor/wallet?walletId=${encodeURIComponent(walletId)}`);
      if (!response.ok) {
        setServiceWallet(null);
        return;
      }
      const data = await response.json();
      setServiceWallet(data.wallet ?? null);
    } catch (error) {
      console.error('[App] Falha ao carregar carteira de serviço:', error);
      setServiceWallet(null);
    } finally {
      setLoadingServiceWallet(false);
    }
  }, []);

  useEffect(() => {
    refreshServiceWallet();
  }, [refreshServiceWallet]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Handler para eventos de storage (mudanças em outras abas/janelas)
    const storageHandler = () => refreshServiceWallet();

    // Handler para evento customizado de seleção de carteira
    const walletSelectedHandler = (event: Event) => {
      console.log('[App] Carteira selecionada, recarregando...', event);
      refreshServiceWallet();
    };

    window.addEventListener('storage', storageHandler);
    window.addEventListener('walletSelected', walletSelectedHandler);

    return () => {
      window.removeEventListener('storage', storageHandler);
      window.removeEventListener('walletSelected', walletSelectedHandler);
    };
  }, [refreshServiceWallet]);

  const effectiveAddress = serviceWallet?.address ?? account?.address ?? null;
  const effectiveNetwork = serviceWallet?.network ?? (account?.network as 'testnet' | 'devnet' | 'mainnet' | undefined) ?? 'testnet';
  const effectiveWalletId = serviceWallet?.id ?? null;
  const isWalletConnected = Boolean(effectiveAddress);

  // Refs para controle de carregamento e prevenção de race conditions
  const isLoadingRef = useRef(false);
  const currentAddressRef = useRef<string | null>(null);
  const currentNetworkRef = useRef<string | null>(null);

  const loadAccountData = useCallback(async () => {
    if (!effectiveAddress) {
      return;
    }

    // Evita carregamentos simultâneos usando ref (não causa re-render)
    if (isLoadingRef.current) {
      return;
    }

    isLoadingRef.current = true;
    setLoadingTokens(true);
    setTokensError(null);

    // Captura o endereço atual para comparar depois
    const loadingAddress = effectiveAddress;
    const loadingNetwork = effectiveNetwork;

    try {
      const [tokens, balance] = await Promise.all([
        getAccountMPTokens(loadingAddress, loadingNetwork),
        getXRPBalance(loadingAddress, loadingNetwork),
      ]);

      // Só atualiza se ainda for a mesma carteira (evita race condition)
      if (currentAddressRef.current === loadingAddress && currentNetworkRef.current === loadingNetwork) {
        setMptokens(tokens);
        setXrpBalance(balance);
        setHasLoadedTokens(true);
      }
    } catch (error) {
      console.error('Erro ao carregar dados da conta XRPL:', error);
      if (currentAddressRef.current === loadingAddress) {
        setTokensError('Não foi possível carregar os dados da conta na XRPL.');
        setMptokens([]);
        setXrpBalance(null);
        setHasLoadedTokens(true);
      }
    } finally {
      isLoadingRef.current = false;
      setLoadingTokens(false);
    }
  }, [effectiveAddress, effectiveNetwork]);

  // Efeito para detectar mudança de carteira e carregar dados
  useEffect(() => {
    const addressChanged = currentAddressRef.current !== effectiveAddress;
    const networkChanged = currentNetworkRef.current !== effectiveNetwork;

    if (addressChanged || networkChanged) {
      // Atualiza refs
      currentAddressRef.current = effectiveAddress;
      currentNetworkRef.current = effectiveNetwork;

      // Limpa dados antigos
      setXrpBalance(null);
      setMptokens([]);
      setHasLoadedTokens(false);
      setTokensError(null);

      // Carrega novos dados se tiver endereço
      if (effectiveAddress) {
        loadAccountData();
      }
    }
  }, [effectiveAddress, effectiveNetwork, loadAccountData]);

  const handleConnect = useCallback(async () => {
    console.log('[App] handleConnect chamado');
    try {
      console.log('[App] Chamando connect()...');
      const success = await connect();
      console.log('[App] Connect retornou:', success);
      if (success) {
        refreshAccount();
      }
    } catch (error) {
      console.error('[App] Erro no handleConnect:', error);
    }
  }, [connect, refreshAccount]);

  const handleDisconnect = useCallback(() => {
    disconnect();
    setMptokens([]);
    setXrpBalance(null);
    setTokensError(null);
    setCopied(false);
    setNoTokensDismissed(false);
    setHasLoadedTokens(false); // Reset flag ao desconectar
  }, [disconnect]);

  const handleDeselectWallet = useCallback(() => {
    // Remove seleção local da carteira do protocolo
    if (typeof window !== 'undefined') {
      localStorage.removeItem('admin:selectedWalletId');
      window.dispatchEvent(new CustomEvent('walletDeselected'));
      window.dispatchEvent(new Event('storage'));
    }

    // Limpa estado
    setServiceWallet(null);
    setMptokens([]);
    setXrpBalance(null);
    setTokensError(null);
    setCopied(false);
    setNoTokensDismissed(false);
    setHasLoadedTokens(false);
  }, []);

  const copyAddress = useCallback(() => {
    const addressToCopy = effectiveAddress;
    if (!addressToCopy || typeof navigator === 'undefined') {
      return;
    }

    navigator.clipboard
      .writeText(addressToCopy)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch((error) => {
        console.error('Erro ao copiar endereço:', error);
      });
  }, [effectiveAddress]);

  const formatAddress = useCallback((address: string) => {
    if (!address) return '';
    return `${address.slice(0, 8)}...${address.slice(-8)}`;
  }, []);

  const fetchAdminProjects = useCallback(async () => {
    try {
      setLoadingProjects(true);
      const response = await fetch('/api/admin/projects');
      if (response.ok) {
        const data = await response.json();
        setAdminProjects(data);
      } else {
        console.error('Erro ao carregar projetos:', await response.text());
      }
    } catch (error) {
      console.error('Erro ao buscar projetos do admin:', error);
    } finally {
      setLoadingProjects(false);
    }
  }, []);

  const fetchAdminInvestments = useCallback(async () => {
    try {
      setLoadingAdminInvestments(true);
      const response = await fetch('/api/admin/investments');
      if (response.ok) {
        const data = await response.json();
        setAdminInvestments(data);
      } else {
        console.error('Erro ao carregar investimentos:', await response.text());
      }
    } catch (error) {
      console.error('Erro ao buscar investimentos do admin:', error);
    } finally {
      setLoadingAdminInvestments(false);
    }
  }, []);

  const handleUpdateInvestmentStatus = useCallback(async (investmentId: string, status: string) => {
    if (!isConnected || !account) {
      alert('Você precisa conectar sua carteira para enviar tokens');
      return;
    }

    try {
      const response = await fetch('/api/admin/investments', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ investmentId, status }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Erro ao atualizar investimento');
      }

      const data = await response.json();

      // Se foi publicado e tem informações de distribuição de tokens, envia os tokens
      if (status === 'published' && data.tokenDistribution && data.tokenDistribution.tokenAmount) {
        try {
          const { sendMPToken } = await import('@/lib/crossmark/transactions');
          const { TOKEN_CONFIG } = await import('@/lib/tokens/presets');

          const config = TOKEN_CONFIG[data.tokenDistribution.currency] || { decimals: 2 };
          const tokenAmountInBaseUnits = (parseFloat(data.tokenDistribution.tokenAmount) * Math.pow(10, config.decimals)).toString();

          // Busca o investimento para obter o endereço do investidor
          const investmentResponse = await fetch(`/api/admin/investments`);
          const investments = await investmentResponse.json();
          const investment = investments.find((inv: any) => inv.id === investmentId);

          if (investment?.user?.walletAddress) {
            const tokenResponse = await sendMPToken({
              sender: account.address,
              destination: investment.user.walletAddress,
              amount: tokenAmountInBaseUnits,
              currency: data.tokenDistribution.currency,
              issuer: account.address,
              memo: `Investimento: ${investment.project?.name || 'Projeto'} - ${data.tokenDistribution.tokenAmount} tokens`,
            });

            const txHash =
              (tokenResponse as any)?.hash ??
              (tokenResponse as any)?.result?.hash ??
              (tokenResponse as any)?.result?.tx_json?.hash ??
              (tokenResponse as any)?.tx_json?.hash ??
              null;

            if (txHash) {
              alert(`Investimento publicado e ${data.tokenDistribution.tokenAmount} tokens enviados com sucesso! Hash: ${txHash.slice(0, 8)}...`);
            } else {
              alert(`Investimento publicado! Enviando ${data.tokenDistribution.tokenAmount} tokens...`);
            }
          } else {
            alert('Investimento publicado, mas não foi possível enviar tokens (endereço do investidor não encontrado)');
          }
        } catch (tokenError: any) {
          console.error('Erro ao enviar tokens:', tokenError);
          alert(`Investimento publicado, mas erro ao enviar tokens: ${tokenError.message}`);
        }
      } else {
        alert(`Investimento ${status === 'published' ? 'publicado' : 'negado'} com sucesso!`);
      }

      // Atualiza a lista de investimentos
      await fetchAdminInvestments();
      // Atualiza também os projetos para refletir o novo total arrecadado
      await fetchAdminProjects();
    } catch (error: any) {
      alert(error.message || 'Erro ao atualizar investimento');
    }
  }, [isConnected, account, fetchAdminInvestments, fetchAdminProjects]);

  const fetchMptIssuances = useCallback(async () => {
    try {
      setLoadingMptIssuances(true);
      const response = await fetch('/api/mpt/issuances');
      if (response.ok) {
        const data = await response.json();
        setMptIssuances(data.issuances || []);
      }
    } catch (error) {
      console.error('Erro ao buscar MPTs:', error);
      setMptIssuances([]);
    } finally {
      setLoadingMptIssuances(false);
    }
  }, []);

  useEffect(() => {
    if (selectedRole === 'administrador') {
      fetchAdminProjects();
      if (adminTab === 'investments') {
        fetchAdminInvestments();
      }
      // Carregar MPTs na aba de projetos (merge) ou na aba de MPTs
      if (adminTab === 'mpts' || adminTab === 'projects') {
        fetchMptIssuances();
      }
    }
  }, [selectedRole, adminTab, fetchAdminProjects, fetchAdminInvestments, fetchMptIssuances]);

  const fetchInvestmentProjects = useCallback(async () => {
    try {
      setLoadingInvestments(true);
      const response = await fetch('/api/investments');
      if (response.ok) {
        const data = await response.json();
        setInvestmentProjects(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.error('Erro ao buscar projetos:', error);
    } finally {
      setLoadingInvestments(false);
    }
  }, []);

  const fetchPortfolio = useCallback(async () => {
    if (!effectiveAddress && !session) return;

    try {
      setLoadingPortfolio(true);
      const walletParam = effectiveAddress ? `?walletAddress=${effectiveAddress}` : '';
      const response = await fetch(`/api/investor/portfolio${walletParam}`);
      if (response.ok) {
        const data = await response.json();
        setPortfolioItems(data.portfolio || []);
      }
    } catch (error) {
      console.error('Erro ao buscar portfólio:', error);
    } finally {
      setLoadingPortfolio(false);
    }
  }, [effectiveAddress, session]);

  useEffect(() => {
    if (investorTab === 'investments') {
      fetchPortfolio();
    }
  }, [investorTab, fetchPortfolio]);

  // Ajusta a aba padrão baseado na disponibilidade
  useEffect(() => {
    if (!session && investorTab === 'investments') {
      setInvestorTab('available-tokens');
    } else if (session && !isWalletConnected && investorTab === 'my-tokens') {
      // Se não há carteira conectada (Crossmark ou ServiceWallet), muda para aba de tokens disponíveis
      setInvestorTab('available-tokens');
    }
  }, [session, isWalletConnected, investorTab]);

  // Carrega investimentos disponíveis quando estiver na aba
  useEffect(() => {
    if (investorTab === 'available-tokens') {
      const loadAvailableTokens = async () => {
        setLoadingAvailableTokens(true);
        try {
          const response = await fetch('/api/investments', {
            credentials: 'include',
          });
          if (response.ok) {
            const projects = await response.json();
            // Converte projetos para o formato esperado
            const tokens = projects.map((project: any) => ({
              id: project.id,
              currency: project.type,
              issuer: project.name,
              name: project.name,
              purpose: project.purpose,
              example: project.example,
              minAmount: project.minAmount,
              maxAmount: project.maxAmount,
              targetAmount: project.targetAmount,
              totalAmount: project.totalAmount,
            }));
            setAvailableTokens(tokens);
          }
        } catch (error) {
          console.error('Erro ao carregar investimentos disponíveis:', error);
        } finally {
          setLoadingAvailableTokens(false);
        }
      };
      loadAvailableTokens();

      // Também carrega os MPT issuances para exibir na seção de tokens
      fetchMptIssuances();
    }
  }, [investorTab, fetchMptIssuances]);

  // Verifica se investimento está mockado (valores hardcoded)
  const isInvestmentMocked = useCallback(() => {
    // Wallet de destino hardcoded (mock)
    const MOCK_DESTINATION_WALLET = 'rN7n7otQDd6FczFgLdSqtcsAUxDkw6fzRH';
    // Taxa de conversão hardcoded (mock)
    const MOCK_XRP_TO_BRL = 2.5;

    // Verifica se está usando valores mockados
    const isMockWallet = true; // Sempre mockado até adicionar campo no projeto
    const isMockRate = true; // Sempre mockado até integrar com oráculo de preço

    return isMockWallet || isMockRate;
  }, []);

  // Função auxiliar para solicitar faucet
  const requestFaucet = useCallback(async (address: string, network: string): Promise<boolean> => {
    if (network === 'mainnet') {
      console.warn('[Faucet] Não disponível na mainnet');
      return false;
    }

    const faucetUrls: Record<string, string> = {
      testnet: 'https://faucet.altnet.rippletest.net/accounts',
      devnet: 'https://faucet.devnet.rippletest.net/accounts',
    };

    const faucetUrl = faucetUrls[network];
    if (!faucetUrl) {
      console.warn('[Faucet] Rede não suportada:', network);
      return false;
    }

    try {
      console.log(`[Faucet] Solicitando XRP para ${address} na ${network}...`);
      const response = await fetch(faucetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: address,
          xrpAmount: '1000',
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`[Faucet] Erro ${response.status}:`, errorText);
        return false;
      }

      const data = await response.json();
      console.log('[Faucet] Sucesso:', data);
      return true;
    } catch (error) {
      console.error('[Faucet] Erro:', error);
      return false;
    }
  }, []);

  const handleInvest = useCallback(async (projectId: string, amount: number) => {
    if (!isWalletConnected || !effectiveAddress) {
      alert('Você precisa conectar sua carteira para investir');
      return;
    }

    // Busca informações do projeto para obter wallet de destino
    const project = availableTokens.find(p => p.id === projectId) ||
      investmentProjects.find(p => p.id === projectId) ||
      mptIssuances.find(p => (p.id === projectId || p.mptokenIssuanceID === projectId));

    if (!project) {
      alert('Projeto não encontrado');
      return;
    }

    // Taxa de conversão R$ para XRP (pode ser configurável depois)
    const XRP_TO_BRL = 2.5;
    const xrpAmount = amount / XRP_TO_BRL;

    // Verifica saldo XRP e solicita faucet se necessário (testnet/devnet)
    if (xrpBalance !== null && xrpBalance < xrpAmount) {
      if (effectiveNetwork !== 'mainnet') {
        const confirmFaucet = confirm(
          `Saldo insuficiente (${xrpBalance.toFixed(2)} XRP). Deseja solicitar XRP do faucet da ${effectiveNetwork}?`
        );

        if (confirmFaucet) {
          const faucetSuccess = await requestFaucet(effectiveAddress, effectiveNetwork);
          if (faucetSuccess) {
            alert('Faucet enviado! Aguarde alguns segundos e tente novamente.');
            // Recarrega o saldo
            await loadAccountData();
            return;
          } else {
            alert('Não foi possível obter XRP do faucet. Tente novamente mais tarde.');
            return;
          }
        } else {
          return;
        }
      } else {
        alert(`Saldo insuficiente. Você tem ${xrpBalance.toFixed(2)} XRP, mas precisa de ${xrpAmount.toFixed(2)} XRP.`);
        return;
      }
    }

    // Wallet de destino (pode ser do projeto ou uma wallet central)
    const destinationWallet = 'rN7n7otQDd6FczFgLdSqtcsAUxDkw6fzRH'; // Wallet de destino padrão

    try {
      let txHash: string | null = null;

      // Verifica se é ServiceWallet ou Crossmark
      if (serviceWallet) {
        // Usa API de pagamento para ServiceWallet
        console.log('[Investimento] Usando ServiceWallet para pagamento...');

        const paymentResponse = await fetch('/api/xrpl/payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            walletId: serviceWallet.id,
            destination: destinationWallet,
            amount: xrpAmount.toString(),
            isXRP: true,
            memo: `Investimento: ${project.name} - R$ ${amount.toFixed(2)}`,
          }),
        });

        const paymentData = await paymentResponse.json();

        if (!paymentResponse.ok) {
          throw new Error(paymentData.error || 'Erro ao enviar pagamento');
        }

        txHash = paymentData.txHash;
        console.log('[Investimento] Pagamento via ServiceWallet:', txHash);
      } else if (isConnected && account) {
        // Usa Crossmark para pagamento
        console.log('[Investimento] Usando Crossmark para pagamento...');

        const { sendXRPPayment, extractTransactionHash } = await import('@/lib/crossmark/transactions');

        const paymentResponse = await sendXRPPayment({
          sender: account.address,
          destination: destinationWallet,
          amount: xrpAmount.toString(),
          memo: `Investimento: ${project.name} - R$ ${amount.toFixed(2)}`,
        });

        console.log('[Investimento] Resposta do Crossmark:', paymentResponse);
        txHash = extractTransactionHash(paymentResponse);

        // Se não encontrou, tenta explorar a estrutura manualmente
        if (!txHash) {
          const responseObj = paymentResponse as any;

          if (responseObj?.response) {
            const innerResponse = responseObj.response;
            txHash =
              innerResponse?.data?.hash ??
              innerResponse?.data?.result?.hash ??
              innerResponse?.data?.result?.tx_json?.hash ??
              innerResponse?.hash ??
              innerResponse?.result?.hash ??
              null;

            if (!txHash) {
              try {
                const { extractHashRecursive } = await import('@/lib/crossmark/hash-extractor');
                txHash = extractHashRecursive(innerResponse);
              } catch (error) {
                console.warn('[Investimento] Erro ao usar busca recursiva:', error);
              }
            }
          }
        }
      } else {
        throw new Error('Nenhuma carteira conectada');
      }

      if (!txHash) {
        throw new Error('Não foi possível obter o hash da transação');
      }

      console.log('[Investimento] Hash extraído com sucesso:', txHash);

      // Registra no banco
      let response;

      // Verifica se é um MPT para chamar a rota de mint
      const mptId = (project as any).xrplIssuanceId || (project as any).mptokenIssuanceID || (project as any).issuanceIdHex;
      const isMPT = Boolean(mptId || (project as any).tokenType || (project as any).investmentType === 'mpt_direct');

      if (isMPT) {
        console.log('[Investimento] Detectado Token MPT. Iniciando Mint...');
        // Calcular quantidade de tokens (Mock: R$ 1,00 por token)
        const tokenPrice = 1;
        const tokensToMint = Math.max(1, Math.floor(amount / tokenPrice));

        // O ID da emissão pode estar no campo 'xrplIssuanceId', 'mptokenIssuanceID' ou no 'id' (se o 'id' for o hex)
        const finalMPTId = mptId || project.id;

        // O endereço do emissor pode estar em project.issuerWallet.address ou project.issuer
        const issuerAddress = (project as any).issuerWallet?.address || (project as any).issuer;

        response = await fetch('/api/mpt/mint', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            holderAddress: effectiveAddress,
            mptokenIssuanceID: finalMPTId,
            amount: tokensToMint.toString(),
            issuerAddress: issuerAddress,
            paymentTxHash: txHash,
            network: effectiveNetwork
          }),
        });
      } else {
        // Projeto de Investimento Padrão
        response = await fetch('/api/investments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            projectId,
            amount,
            walletAddress: effectiveAddress,
            txHash,
            xrpAmount,
          }),
        });
      }

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Erro ao registrar investimento');
      }

      // Atualiza saldo XRP
      if (xrpBalance !== null) {
        setXrpBalance(xrpBalance - xrpAmount);
      }

      await fetchInvestmentProjects();
      alert(`Investimento de ${xrpAmount.toFixed(2)} XRP realizado com sucesso! Hash: ${txHash.slice(0, 8)}...`);
    } catch (error: any) {
      console.error('Erro ao investir:', error);
      alert(error.message || 'Erro ao realizar investimento');
      throw error;
    }
  }, [isWalletConnected, effectiveAddress, effectiveNetwork, serviceWallet, isConnected, account, xrpBalance, availableTokens, investmentProjects, mptIssuances, fetchInvestmentProjects, fetchPortfolio, requestFaucet, loadAccountData]);

  // Nota: O carregamento de dados agora é tratado pelo useEffect consolidado
  // que detecta mudanças em effectiveAddress e effectiveNetwork (linhas ~265-280)

  useEffect(() => {
    if (mptokens.length > 0) {
      setNoTokensDismissed(false);
    }
  }, [mptokens.length]);

  const handleCreateProject = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!session) {
      alert('Você precisa estar logado para criar projetos');
      return;
    }

    try {
      setIsCreating(true);
      const response = await fetch('/api/admin/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Erro ao criar projeto');
      }

      // Limpar formulário e fechar modal
      setFormData({
        name: '',
        type: 'LAND',
        description: '',
        purpose: '',
        example: '',
        minAmount: '',
        maxAmount: '',
        targetAmount: '',
      });
      setShowCreateModal(false);

      // Atualizar lista de projetos
      await fetchAdminProjects();

      alert('Projeto criado com sucesso!');
    } catch (error: any) {
      alert(error.message || 'Erro ao criar projeto');
    } finally {
      setIsCreating(false);
    }
  };

  const handleIssueToken = useCallback(
    async (project: AdminProject) => {
      if (!isConnected || !account) {
        setIssuanceError('Conecte sua carteira Crossmark antes de emitir tokens.');
        setIssuanceSuccess(null);
        return;
      }

      const config = TOKEN_CONFIG[project.type] ?? { decimals: 2, transferable: true };
      const decimals = config.decimals;
      const transferable = config.transferable;

      const baseUnitsNumber = Math.round(project.targetAmount * Math.pow(10, decimals));

      if (!Number.isFinite(baseUnitsNumber) || baseUnitsNumber <= 0) {
        setIssuanceError('Valor de emissão inválido. Verifique a meta do projeto.');
        setIssuanceSuccess(null);
        return;
      }

      const baseUnits = baseUnitsNumber.toString();

      const metadata: MPTokenMetadata = {
        name: project.name,
        description: project.description ?? undefined,
        purpose: project.purpose,
        // Propriedades adicionais via index signature
        type: project.type,
        example: project.example ?? undefined,
        minAmount: project.minAmount,
        maxAmount: project.maxAmount ?? undefined,
        targetAmount: project.targetAmount,
        status: project.status,
        generatedAt: new Date().toISOString(),
      } satisfies MPTokenMetadata;

      setIssuanceError(null);
      setIssuanceSuccess(null);
      setIssuingProjectId(project.id);

      try {
        const transaction = buildMPTokenIssuanceTransaction({
          issuer: account.address,
          currency: project.type,
          amount: baseUnits,
          decimals,
          transferable,
          metadata,
        });

        const response = await signAndSubmitTransaction(transaction);

        const responseError =
          (response as any)?.error ??
          (response as any)?.data?.error ??
          (response as any)?.result?.error;
        if (responseError) {
          throw new Error(responseError.message ?? 'Transação rejeitada pela Crossmark.');
        }

        const txHash = extractTransactionHash(response);

        if (!txHash) {
          throw new Error('Não foi possível identificar o hash da transação emitida.');
        }

        await registerIssuance({
          projectId: project.id,
          projectName: project.name,
          tokenType: project.type,
          currency: (transaction.Currency as string) ?? project.type,
          amount: baseUnits,
          decimals,
          issuer: account.address,
          network: account.network,
          txHash,
          metadata,
          rawResponse: response,
        });

        setIssuanceSuccess(`Token ${project.name} emitido com sucesso. TX: ${txHash}`);

        if (selectedRole === 'administrador') {
          await fetchAdminProjects();
        }

        await refreshAccount();
        setHasLoadedTokens(false); // Permite recarregar após emissão
        await loadAccountData();
      } catch (error) {
        console.error('Erro ao emitir token:', error);
        const message = error instanceof Error ? error.message : 'Falha ao emitir token.';
        setIssuanceError(message);
        try {
          // Assuming registerAction is available from @/lib/elysia-client or similar
          // This part of the code was not provided in the original file,
          // so it's commented out to avoid errors.
          // await registerAction({
          //   type: 'error',
          //   token: { currency: project.type, issuer: account?.address ?? 'unknown' },
          //   actor: account?.address ?? 'unknown',
          //   target: project.name,
          //   network: account?.network ?? 'testnet',
          //   txHash: 'n/a',
          //   metadata: { context: 'issuance', message },
          // });
        } catch (registerError) {
          console.warn('Falha ao registrar erro no Elysia:', registerError);
        }
        setIssuingProjectId(null);
      }
    },
    [
      account,
      isConnected,
      selectedRole,
      fetchAdminProjects,
      refreshAccount,
      loadAccountData,
    ],
  );

  const handleUploadFile = useCallback(async () => {
    if (!selectedProjectForUpload || !uploadFile) {
      alert('Selecione um projeto e um arquivo');
      return;
    }

    setUploadingFile(true);
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('projectId', selectedProjectForUpload);
      if (uploadDescription) {
        formData.append('description', uploadDescription);
      }

      const response = await fetch('/api/admin/projects/files', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Erro ao fazer upload');
      }

      // Limpar formulário
      setUploadFile(null);
      setUploadDescription('');
      setShowUploadModal(false);
      setSelectedProjectForUpload(null);

      alert('Arquivo enviado com sucesso!');
    } catch (error: any) {
      alert(error.message || 'Erro ao fazer upload do arquivo');
    } finally {
      setUploadingFile(false);
    }
  }, [selectedProjectForUpload, uploadFile, uploadDescription]);

  const openUploadModal = useCallback((projectId: string) => {
    setSelectedProjectForUpload(projectId);
    setShowUploadModal(true);
  }, []);

  const steps = [
    {
      icon: Download,
      text: 'Instale a extensão Crossmark no seu navegador',
      color: 'text-blue-500 dark:text-blue-400'
    },
    {
      icon: MousePointerClick,
      text: 'Clique em "Conectar Crossmark" acima',
      color: 'text-green-500 dark:text-green-400'
    },
    {
      icon: CheckCircle2,
      text: 'Aprove a conexão na extensão',
      color: 'text-purple-500 dark:text-purple-400'
    },
    {
      icon: Sparkles,
      text: 'Visualize seus tokens MPT automaticamente',
      color: 'text-yellow-500 dark:text-yellow-400'
    }
  ];

  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-gray-100 dark:from-gray-900 dark:via-gray-800 dark:to-gray-900 transition-colors duration-300 relative overflow-hidden">
      <BackgroundParticles />

      {/* Header com Wallet e Theme Toggle */}
      <div className="fixed top-4 right-4 z-50 flex items-center gap-3">
        <WalletSelector />
        <ThemeToggle />
      </div>

      <div className="container mx-auto px-4 py-8 md:py-12">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-center mb-12"
        >
          <div className="flex items-center justify-center gap-3 mb-4">
            <Building2 className="w-10 h-10 text-blue-600 dark:text-blue-400" />
            <h1 className="text-4xl md:text-5xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 dark:from-blue-400 dark:to-purple-400 bg-clip-text text-transparent">
              Terra.FI
            </h1>
          </div>
          <p className="text-lg md:text-xl text-gray-600 dark:text-gray-300">
            Plataforma de Tokenização de Terrenos na XRPL
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-4 justify-center items-center">
            <Link
              href="/tokens/create"
              className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl font-semibold shadow-lg hover:shadow-xl transition-all duration-300"
            >
              <Sparkles className="w-5 h-5" />
              Criar Tokens MPT
            </Link>
            <Link
              href="/tokens/trade"
              className="inline-flex items-center gap-2 px-6 py-3 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-700 rounded-xl font-semibold shadow hover:shadow-md transition-all duration-300"
            >
              <Coins className="w-5 h-5" />
              Trading Desk
            </Link>
            <Link
              href="/revenue"
              className="inline-flex items-center gap-2 px-6 py-3 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-700 rounded-xl font-semibold shadow hover:shadow-md transition-all duration-300"
            >
              <DollarSign className="w-5 h-5" />
              Distribuir Receitas
            </Link>
            <Link
              href="/Terra_fi.md"
              className="inline-flex items-center gap-2 px-6 py-3 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-700 rounded-xl font-semibold shadow hover:shadow-md transition-all duration-300"
            >
              <Info className="w-5 h-5" />
              Blueprint Terra.FI
            </Link>
          </div>
        </motion.div>

        {/* Role Selection */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="flex justify-center gap-4 mb-8"
        >
          <button
            onClick={() => setSelectedRole('investidor')}
            className={`px-6 py-3 rounded-xl font-semibold transition-all duration-300 transform hover:scale-105 ${selectedRole === 'investidor'
              ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/50 dark:bg-blue-500 dark:shadow-blue-400/50'
              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 shadow-md hover:shadow-lg'
              }`}
          >
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5" />
              Investidor
            </div>
          </button>
          <button
            onClick={() => setSelectedRole('administrador')}
            className={`px-6 py-3 rounded-xl font-semibold transition-all duration-300 transform hover:scale-105 ${selectedRole === 'administrador'
              ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/50 dark:bg-blue-500 dark:shadow-blue-400/50'
              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 shadow-md hover:shadow-lg'
              }`}
          >
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5" />
              Administrador
            </div>
          </button>
        </motion.div>

        {/* Investor Panel */}
        {selectedRole === 'investidor' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4 }}
            className="max-w-4xl mx-auto"
          >
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-8 md:p-12 mb-8 border border-gray-200 dark:border-gray-700">
              <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex-1">
                  <h2 className="text-2xl md:text-3xl font-bold text-gray-800 dark:text-white mb-2">
                    Painel do Investidor
                  </h2>
                  <p className="text-gray-600 dark:text-gray-300 text-lg">
                    Visualize seus tokens MPT na XRPL
                  </p>
                </div>
                {serviceWallet ? (
                  <div className="flex flex-col items-end gap-3">
                    <div className="flex items-center gap-3">
                      <div className="bg-purple-100 dark:bg-purple-900/30 px-4 py-2 rounded-lg">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 bg-purple-500 rounded-full animate-pulse" />
                          <span className="text-sm font-semibold text-purple-700 dark:text-purple-300">
                            Carteira do protocolo
                          </span>
                        </div>
                      </div>
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={handleDeselectWallet}
                        className="px-4 py-2 bg-purple-500 hover:bg-purple-600 text-white rounded-lg font-semibold text-sm shadow-md hover:shadow-lg transition-all duration-300 flex items-center gap-2"
                      >
                        <LogOut className="w-4 h-4" />
                        Desselecionar
                      </motion.button>
                    </div>
                    <div className="flex items-center gap-2 bg-gray-100 dark:bg-gray-700 px-4 py-2 rounded-lg">
                      <span className="text-sm font-mono text-gray-700 dark:text-gray-300">
                        {formatAddress(serviceWallet.address)}
                      </span>
                      <motion.button
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={copyAddress}
                        className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                        aria-label="Copiar endereço"
                      >
                        {copied ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4 text-gray-500" />}
                      </motion.button>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Rede: {serviceWallet.network.toUpperCase()} • Tipo: {serviceWallet.type}
                    </p>
                  </div>
                ) : isConnected && account ? (
                  <div className="flex flex-col items-end gap-3">
                    <div className="flex items-center gap-3">
                      <div className="bg-green-100 dark:bg-green-900/30 px-4 py-2 rounded-lg">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                          <span className="text-sm font-semibold text-green-700 dark:text-green-400">
                            Conectado
                          </span>
                        </div>
                      </div>
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={handleDisconnect}
                        className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg font-semibold text-sm shadow-md hover:shadow-lg transition-all duration-300 flex items-center gap-2"
                      >
                        <LogOut className="w-4 h-4" />
                        Desconectar
                      </motion.button>
                    </div>
                    <div className="flex items-center gap-2 bg-gray-100 dark:bg-gray-700 px-4 py-2 rounded-lg">
                      <span className="text-sm font-mono text-gray-700 dark:text-gray-300">
                        {formatAddress(account.address)}
                      </span>
                      <motion.button
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={copyAddress}
                        className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                        aria-label="Copiar endereço"
                      >
                        {copied ? (
                          <Check className="w-4 h-4 text-green-500" />
                        ) : (
                          <Copy className="w-4 h-4 text-gray-500" />
                        )}
                      </motion.button>
                    </div>
                  </div>
                ) : (
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={handleConnect}
                    disabled={isWalletLoading}
                    className="px-8 py-4 bg-gradient-to-r from-blue-600 to-purple-600 dark:from-blue-500 dark:to-purple-500 text-white rounded-xl font-semibold text-lg shadow-lg hover:shadow-xl transition-all duration-300 flex items-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isWalletLoading ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Conectando...
                      </>
                    ) : !isInstalled ? (
                      <>
                        <Download className="w-6 h-6" />
                        Instalar Crossmark
                      </>
                    ) : (
                      <>
                        <Wallet className="w-6 h-6" />
                        Conectar Crossmark
                      </>
                    )}
                  </motion.button>
                )}
              </div>

              {!serviceWallet && !isInstalled && !isConnected && !isWalletLoading && (
                <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-700 rounded-lg">
                  <p className="text-sm text-blue-700 dark:text-blue-300">
                    A extensão Crossmark não foi detectada. Baixe em{' '}
                    <a
                      className="underline hover:text-blue-600 dark:hover:text-blue-400"
                      href="https://www.crossmark.io/download"
                      target="_blank"
                      rel="noreferrer"
                    >
                      crossmark.io/download
                    </a>{' '}
                    e tente novamente.
                  </p>
                </div>
              )}

              {!serviceWallet && crossmarkError && (
                <div className="mt-4 p-4 bg-red-100 dark:bg-red-900/30 border border-red-200 dark:border-red-700 rounded-lg">
                  <div className="flex items-start gap-3 text-red-700 dark:text-red-300">
                    <AlertCircle className="w-5 h-5 mt-1" />
                    <p className="text-sm">{crossmarkError}</p>
                  </div>
                </div>
              )}

              {isWalletConnected && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4"
                >
                  <div className="p-5 bg-gradient-to-br from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20 rounded-2xl border border-blue-200 dark:border-blue-800 shadow-lg">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="p-2 bg-blue-500/10 dark:bg-blue-400/20 rounded-lg">
                        <Zap className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                      </div>
                      <p className="text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wide">
                        Rede
                      </p>
                    </div>
                    <p className="text-xl font-bold text-gray-800 dark:text-white capitalize">
                      {effectiveNetwork}
                    </p>
                  </div>
                  {xrpBalance !== null && (
                    <div className="p-5 bg-gradient-to-br from-yellow-50 to-orange-50 dark:from-yellow-900/20 dark:to-orange-900/20 rounded-2xl border border-yellow-200 dark:border-yellow-800 shadow-lg">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="p-2 bg-yellow-500/10 dark:bg-yellow-400/20 rounded-lg">
                          <Coins className="w-5 h-5 text-yellow-600 dark:text-yellow-400" />
                        </div>
                        <p className="text-xs font-semibold text-yellow-600 dark:text-yellow-400 uppercase tracking-wide">
                          Saldo XRP
                        </p>
                      </div>
                      <p className="text-xl font-bold text-gray-800 dark:text-white">
                        {xrpBalance.toFixed(2)} <span className="text-sm text-gray-500 dark:text-gray-400">XRP</span>
                      </p>
                    </div>
                  )}
                </motion.div>
              )}

              {/* Abas do Investidor - só aparecem quando wallet está conectada */}
              {isWalletConnected && (
                <div className="mt-12 pt-8 border-t border-gray-200 dark:border-gray-700">
                  <div className="flex gap-2 mb-8 bg-gray-100 dark:bg-gray-800/50 p-1.5 rounded-2xl border border-gray-200 dark:border-gray-700">
                    <motion.button
                      onClick={() => setInvestorTab('available-tokens')}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      className={`flex-1 px-4 py-3 font-semibold transition-all duration-300 rounded-xl ${investorTab === 'available-tokens'
                        ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                        }`}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <TrendingUp className="w-5 h-5" />
                        Investimentos
                      </div>
                    </motion.button>
                    <motion.button
                      onClick={() => setInvestorTab('my-tokens')}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      className={`flex-1 px-4 py-3 font-semibold transition-all duration-300 rounded-xl ${investorTab === 'my-tokens'
                        ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                        }`}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <Coins className="w-5 h-5" />
                        Meus Tokens
                      </div>
                    </motion.button>
                    {session && (
                      <motion.button
                        onClick={() => setInvestorTab('investments')}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        className={`flex-1 px-4 py-3 font-semibold transition-all duration-300 rounded-xl ${investorTab === 'investments'
                          ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg'
                          : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                          }`}
                      >
                        <div className="flex items-center justify-center gap-2">
                          <TrendingUp className="w-5 h-5" />
                          Meus Investimentos
                        </div>
                      </motion.button>
                    )}
                  </div>

                  {/* Conteúdo da aba Investimentos */}
                  {investorTab === 'investments' && (
                    <div className="space-y-6">
                      {loadingPortfolio ? (
                        <div className="flex justify-center py-20">
                          <div className="text-center">
                            <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                            <p className="text-gray-600 dark:text-gray-300 font-medium animate-pulse">
                              Consolidando seu portfólio...
                            </p>
                          </div>
                        </div>
                      ) : portfolioItems.length === 0 ? (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="bg-white dark:bg-gray-800/90 rounded-3xl shadow-xl p-12 text-center border border-gray-200 dark:border-gray-700 backdrop-blur-sm"
                        >
                          <div className="w-20 h-20 bg-gradient-to-br from-blue-100 to-purple-100 dark:from-blue-900/30 dark:to-purple-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Briefcase className="w-10 h-10 text-blue-500 dark:text-blue-400" />
                          </div>
                          <h3 className="text-2xl font-bold text-gray-800 dark:text-white mb-2">
                            Seu Portfólio está vazio
                          </h3>
                          <p className="text-gray-600 dark:text-gray-300 mb-6 max-w-md mx-auto">
                            Você ainda não realizou nenhum investimento. Explore os ativos disponíveis e comece a construir seu patrimônio RWA.
                          </p>
                          <button
                            onClick={() => setInvestorTab('available-tokens')}
                            className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl font-semibold hover:shadow-lg transition-all"
                          >
                            Ver Projetos Disponíveis
                            <ArrowRight className="w-5 h-5" />
                          </button>
                        </motion.div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {portfolioItems.map((item, index) => {
                            const ItemIcon = item.type === 'MPT' ? Coins : (typeIcons[item.category as keyof typeof typeIcons] || Briefcase);
                            const itemColor = typeColors[item.category as keyof typeof typeColors] || 'from-blue-400 to-blue-600';

                            return (
                              <motion.div
                                key={item.id}
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: index * 0.1 }}
                                className="group relative bg-white dark:bg-gray-800/90 rounded-3xl p-6 border border-gray-200 dark:border-gray-700 shadow-lg hover:shadow-2xl transition-all duration-300 overflow-hidden"
                              >
                                <div className={`absolute inset-0 bg-gradient-to-br ${itemColor} opacity-0 group-hover:opacity-5 transition-opacity duration-300`} />

                                <div className="flex items-start justify-between mb-4">
                                  <div className="flex items-center gap-4">
                                    <div className={`p-3 bg-gradient-to-br ${itemColor} rounded-xl shadow-lg`}>
                                      <ItemIcon className="w-6 h-6 text-white" />
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <h4 className="font-bold text-lg text-gray-800 dark:text-white truncate max-w-[150px]">
                                          {item.name}
                                        </h4>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${item.type === 'MPT' ? 'bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400' : 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'
                                          }`}>
                                          {item.type}
                                        </span>
                                      </div>
                                      <p className="text-xs text-gray-500 dark:text-gray-400">
                                        {new Date(item.date).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <p className="font-bold text-gray-800 dark:text-white">
                                      {item.type === 'MPT' ? `${parseFloat(item.tokenAmount).toLocaleString('pt-BR')} tokens` : `R$ ${item.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
                                    </p>
                                    <p className="text-[10px] text-gray-500 font-medium uppercase tracking-wider">
                                      Valor Investido
                                    </p>
                                  </div>
                                </div>

                                <div className="space-y-3">
                                  <div className="flex items-center justify-between p-2 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-800">
                                    <div className="flex items-center gap-2">
                                      <Clock className="w-3 h-3 text-gray-400" />
                                      <span className="text-xs text-gray-500 dark:text-gray-400">Status</span>
                                    </div>
                                    <span className="text-xs font-bold text-green-500 uppercase">{item.status}</span>
                                  </div>

                                  {item.txHash && (
                                    <a
                                      href={`https://${effectiveNetwork === 'mainnet' ? 'xrpscan.com' : effectiveNetwork === 'devnet' ? 'devnet.xrpscan.com' : 'testnet.xrpscan.com'}/tx/${item.txHash}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center justify-between p-2 rounded-xl bg-blue-50/50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30 group/link transition-all"
                                    >
                                      <div className="flex items-center gap-2">
                                        <Shield className="w-3 h-3 text-blue-500" />
                                        <span className="text-xs text-blue-600 dark:text-blue-400">Comprovante On-Chain</span>
                                      </div>
                                      <ArrowUpRight className="w-3 h-3 text-blue-500 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5 transition-transform" />
                                    </a>
                                  )}
                                </div>
                              </motion.div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Conteúdo da aba Meus Tokens */}
                  {investorTab === 'my-tokens' && (
                    <div>
                      {!isWalletConnected ? (
                        <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                          <Coins className="w-12 h-12 mx-auto mb-2 opacity-50" />
                          <p>Conecte sua carteira para ver seus tokens</p>
                        </div>
                      ) : loadingTokens ? (
                        <div className="flex justify-center py-8">
                          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                        </div>
                      ) : tokensError ? (
                        <div className="flex items-start gap-3 p-4 bg-red-100 dark:bg-red-900/30 border border-red-200 dark:border-red-700 rounded-lg text-red-700 dark:text-red-300">
                          <AlertCircle className="w-5 h-5 mt-1" />
                          <p className="text-sm">{tokensError}</p>
                        </div>
                      ) : mptokens.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {mptokens.map((token, index) => {
                            const tokenType = token.currency?.slice(0, 4) || 'MPT';
                            const TokenIcon = typeIcons[tokenType as keyof typeof typeIcons] || Coins;
                            const tokenColor = typeColors[tokenType as keyof typeof typeColors] || 'from-blue-400 to-blue-600';

                            return (
                              <motion.div
                                key={`${token.currency}-${token.issuer}-${index}`}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: index * 0.1 }}
                                whileHover={{ scale: 1.02, y: -2 }}
                                className="group relative p-5 bg-white dark:bg-gray-800/90 rounded-2xl border border-gray-200 dark:border-gray-700 hover:border-blue-300 dark:hover:border-blue-600 hover:shadow-xl transition-all duration-300 overflow-hidden backdrop-blur-sm"
                              >
                                <div className={`absolute inset-0 bg-gradient-to-br ${tokenColor} opacity-0 group-hover:opacity-5 transition-opacity duration-300`} />
                                <div className="relative flex items-center justify-between">
                                  <div className="flex items-center gap-4 flex-1 min-w-0">
                                    <div className={`p-3 bg-gradient-to-br ${tokenColor} rounded-xl shadow-lg`}>
                                      <TokenIcon className="w-6 h-6 text-white" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="font-bold text-lg text-gray-800 dark:text-white mb-1 truncate">
                                        {token.currency}
                                      </p>
                                      <p className="text-xs text-gray-500 dark:text-gray-400 font-mono truncate">
                                        {token.issuer ? `${token.issuer.slice(0, 10)}...${token.issuer.slice(-6)}` : 'N/A'}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="text-right ml-4">
                                    <p className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 dark:from-blue-400 dark:to-purple-400 bg-clip-text text-transparent">
                                      {parseFloat(token.balance).toLocaleString('pt-BR', {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 6,
                                      })}
                                    </p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                      tokens
                                    </p>
                                  </div>
                                </div>
                              </motion.div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                          <Coins className="w-12 h-12 mx-auto mb-2 opacity-50" />
                          <p>Nenhum token MPT encontrado</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Conteúdo da aba Investimentos Disponíveis */}
                  {investorTab === 'available-tokens' && (
                    <div>
                      {loadingAvailableTokens ? (
                        <div className="flex justify-center py-12">
                          <div className="text-center">
                            <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                            <p className="text-gray-600 dark:text-gray-300">Carregando investimentos disponíveis...</p>
                          </div>
                        </div>
                      ) : availableTokens.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {availableTokens.map((project) => (
                            <InvestmentCard
                              key={project.id || `${project.currency}-${project.issuer}`}
                              project={{
                                id: project.id || '',
                                name: project.name,
                                type: project.currency,
                                purpose: project.purpose,
                                example: project.example || '',
                                minAmount: project.minAmount || 0,
                                maxAmount: project.maxAmount || 0,
                                targetAmount: project.targetAmount || 0,
                                totalAmount: project.totalAmount || 0,
                                status: 'published',
                              }}
                              onInvest={handleInvest}
                              isMocked={isInvestmentMocked()}
                            />
                          ))}
                        </div>
                      ) : (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="bg-white dark:bg-gray-800/90 rounded-3xl shadow-xl p-12 text-center border border-gray-200 dark:border-gray-700 backdrop-blur-sm"
                        >
                          <div className="w-20 h-20 bg-gradient-to-br from-blue-100 to-purple-100 dark:from-blue-900/30 dark:to-purple-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                            <TrendingUp className="w-10 h-10 text-blue-500 dark:text-blue-400" />
                          </div>
                          <h3 className="text-xl font-bold text-gray-800 dark:text-white mb-2">
                            Nenhum investimento disponível
                          </h3>
                          <p className="text-gray-600 dark:text-gray-300">
                            Novos projetos de investimento serão adicionados em breve.
                          </p>
                        </motion.div>
                      )}

                      {/* Seção de Tokens MPT Disponíveis */}
                      {mptIssuances.length > 0 && (
                        <div className="mt-10">
                          <div className="flex items-center gap-3 mb-6">
                            <div className="p-2 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-xl">
                              <Layers className="w-6 h-6 text-white" />
                            </div>
                            <h3 className="text-xl font-bold text-gray-800 dark:text-white">
                              Tokens MPT Disponíveis
                            </h3>
                            <span className="px-3 py-1 bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 text-sm font-semibold rounded-full">
                              {mptIssuances.length} token{mptIssuances.length !== 1 ? 's' : ''}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {mptIssuances.map((mpt, index) => {
                              const tokenType = mpt.tokenType?.toUpperCase() || mpt.type?.toUpperCase() || 'MPT';
                              const TokenIcon = typeIcons[tokenType as keyof typeof typeIcons] || Coins;
                              const tokenColor = typeColors[tokenType as keyof typeof typeColors] || 'from-purple-400 to-purple-600';

                              return (
                                <InvestmentCard
                                  key={mpt.id || mpt.mptokenIssuanceID || index}
                                  project={{
                                    id: mpt.id || mpt.mptokenIssuanceID || '',
                                    name: mpt.ticker || mpt.currency || mpt.name || 'Token MPT',
                                    type: mpt.currency || tokenType,
                                    purpose: mpt.metadata?.description || `Token MPT do tipo ${tokenType} disponível para investimento`,
                                    // Mock de preço para visualização
                                    example: `1 token = R$ 10,00`,
                                    minAmount: 1,
                                    maxAmount: mpt.maximumAmount ? parseInt(mpt.maximumAmount, 10) : 1000000,
                                    // Mock de meta financeira baseado no supply maximo * R$ 10
                                    targetAmount: mpt.maximumAmount ? parseInt(mpt.maximumAmount, 10) * 10 : 100000,
                                    // Mock de arrecadação (0 por enquanto)
                                    totalAmount: 0,
                                    status: 'published',
                                    // Propriedades extras para identificação no handleInvest
                                    xrplIssuanceId: mpt.xrplIssuanceId,
                                    issuerWallet: mpt.issuerWallet,
                                    investmentType: 'mpt_direct'
                                  }}
                                  onInvest={handleInvest}
                                  isMocked={isInvestmentMocked()}
                                />
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Animated Wallet Icon - só aparece quando não está logado nem conectado */}
              {!session && !isWalletConnected && (
                <div className="mt-8 flex justify-center">
                  <motion.div
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.5, type: 'spring', stiffness: 100 }}
                    className="w-64 h-64 relative flex items-center justify-center"
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-blue-400/20 to-purple-400/20 rounded-full blur-2xl animate-pulse" />
                    <motion.div
                      animate={{
                        rotate: [0, 10, -10, 10, -10, 0],
                        scale: [1, 1.1, 1],
                      }}
                      transition={{
                        duration: 2,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                      className="relative z-10"
                    >
                      <Wallet className="w-32 h-32 text-blue-600 dark:text-blue-400" />
                    </motion.div>
                    <motion.div
                      animate={{
                        rotate: 360,
                      }}
                      transition={{
                        duration: 20,
                        repeat: Infinity,
                        ease: 'linear',
                      }}
                      className="absolute inset-0 flex items-center justify-center"
                    >
                      <Coins className="w-16 h-16 text-yellow-500/30 dark:text-yellow-400/30 absolute -top-4 -right-4" />
                      <Zap className="w-12 h-12 text-purple-500/30 dark:text-purple-400/30 absolute -bottom-4 -left-4" />
                    </motion.div>
                  </motion.div>
                </div>
              )}
            </div>

            {/* Getting Started Section */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.3 }}
              className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-8 md:p-12 border border-gray-200 dark:border-gray-700"
            >
              <h3 className="text-2xl md:text-3xl font-bold text-gray-800 dark:text-white mb-8 text-center">
                Como começar?
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {steps.map((step, index) => {
                  const Icon = step.icon;
                  return (
                    <motion.div
                      key={index}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.4, delay: 0.4 + index * 0.1 }}
                      className="flex items-start gap-4 p-4 rounded-xl bg-gray-50 dark:bg-gray-700/50 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors duration-300"
                    >
                      <div className={`p-3 rounded-lg bg-white dark:bg-gray-800 shadow-md ${step.color}`}>
                        <Icon className="w-6 h-6" />
                      </div>
                      <div className="flex-1">
                        <span className="text-sm font-semibold text-gray-500 dark:text-gray-400 mb-1 block">
                          Passo {index + 1}
                        </span>
                        <p className="text-gray-700 dark:text-gray-300 font-medium">
                          {step.text}
                        </p>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Administrator Panel */}
        {selectedRole === 'administrador' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4 }}
            className="max-w-6xl mx-auto"
          >
            {/* Header Section */}
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-8 md:p-12 mb-8 border border-gray-200 dark:border-gray-700"
            >
              <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex-1">
                  <h2 className="text-2xl md:text-3xl font-bold text-gray-800 dark:text-white mb-2">
                    Painel Administrativo
                  </h2>
                  <p className="text-gray-600 dark:text-gray-300 text-lg">
                    Emita Multi-Purpose Tokens (MPTs) na XRPL
                  </p>
                </div>
                <div className="flex gap-4">
                  {session && (
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setShowCreateModal(true)}
                      className="px-6 py-4 bg-gradient-to-r from-green-600 to-green-700 dark:from-green-500 dark:to-green-600 text-white rounded-xl font-semibold text-lg shadow-lg hover:shadow-xl transition-all duration-300 flex items-center gap-3"
                    >
                      <Plus className="w-6 h-6" />
                      Criar Novo Investimento
                    </motion.button>
                  )}
                  {isConnected && account ? (
                    <div className="flex items-center gap-3 bg-gray-100 dark:bg-gray-700 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600">
                      <span className="text-sm font-mono text-gray-700 dark:text-gray-300">
                        {formatAddress(account.address)}
                      </span>
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={handleDisconnect}
                        className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg font-semibold text-sm shadow-md hover:shadow-lg transition-all duration-300 flex items-center gap-2"
                      >
                        <LogOut className="w-4 h-4" />
                        Desconectar
                      </motion.button>
                    </div>
                  ) : (
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={handleConnect}
                      disabled={isWalletLoading}
                      className="px-8 py-4 bg-gradient-to-r from-blue-600 to-purple-600 dark:from-blue-500 dark:to-purple-500 text-white rounded-xl font-semibold text-lg shadow-lg hover:shadow-xl transition-all duration-300 flex items-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isWalletLoading ? (
                        <>
                          <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Conectando...
                        </>
                      ) : !isInstalled ? (
                        <>
                          <Download className="w-6 h-6" />
                          Instalar Crossmark
                        </>
                      ) : (
                        <>
                          <Wallet className="w-6 h-6" />
                          Conectar Crossmark
                        </>
                      )}
                    </motion.button>
                  )}
                </div>
              </div>
            </motion.div>

            {/* Tabs do Admin */}
            <div className="flex flex-wrap gap-2 md:gap-4 mb-6 border-b border-gray-200 dark:border-gray-700">
              <button
                onClick={() => setAdminTab('projects')}
                className={`px-4 py-2 font-semibold transition-all duration-300 border-b-2 ${adminTab === 'projects'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400'
                  : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                  }`}
              >
                Projetos
              </button>
              <button
                onClick={() => setAdminTab('investments')}
                className={`px-4 py-2 font-semibold transition-all duration-300 border-b-2 ${adminTab === 'investments'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400'
                  : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                  }`}
              >
                Investimentos
              </button>
              <button
                onClick={() => setAdminTab('mpts')}
                className={`px-4 py-2 font-semibold transition-all duration-300 border-b-2 flex items-center gap-2 ${adminTab === 'mpts'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400'
                  : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                  }`}
              >
                <Layers className="w-4 h-4" />
                MPTs Emitidos
              </button>
              <Link
                href="/admin/mpt"
                className="px-4 py-2 font-semibold transition-all duration-300 border-b-2 border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                Criar MPT
              </Link>
              <Link
                href="/admin/wallets"
                className="px-4 py-2 font-semibold transition-all duration-300 border-b-2 border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 flex items-center gap-2"
              >
                <KeyRound className="w-4 h-4" />
                Carteiras
              </Link>
            </div>

            {(issuanceSuccess || issuanceError) && (
              <div className="mb-6">
                {issuanceSuccess && (
                  <div className="flex items-start gap-3 p-4 rounded-xl border border-green-300 bg-green-50 text-green-700 dark:border-green-700 dark:bg-green-900/30 dark:text-green-300">
                    <Info className="w-5 h-5 mt-1" />
                    <div>
                      <p className="font-semibold">Emissão registrada</p>
                      <p className="text-sm">{issuanceSuccess}</p>
                    </div>
                  </div>
                )}
                {issuanceError && (
                  <div className="mt-3 flex items-start gap-3 p-4 rounded-xl border border-red-300 bg-red-50 text-red-700 dark:border-red-700 dark:bg-red-900/30 dark:text-red-300">
                    <AlertCircle className="w-5 h-5 mt-1" />
                    <div>
                      <p className="font-semibold">Erro durante emissão</p>
                      <p className="text-sm">{issuanceError}</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Conteúdo da aba Projetos */}
            {adminTab === 'projects' && (
              <>
                {/* MPT Cards Grid */}
                {loadingProjects ? (
                  <div className="text-center py-12">
                    <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                    <p className="text-gray-600 dark:text-gray-300">Carregando projetos...</p>
                  </div>
                ) : adminProjects.length === 0 ? (
                  <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-12 text-center">
                    <p className="text-gray-600 dark:text-gray-300 text-lg">
                      Nenhum projeto cadastrado. Execute o seed do banco de dados.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {adminProjects.map((project, index) => {
                      const Icon = typeIcons[project.type as keyof typeof typeIcons] || Mountain;
                      const colorClass = typeColors[project.type as keyof typeof typeColors] || 'from-blue-400 to-blue-600';

                      return (
                        <motion.div
                          key={project.id}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.5, delay: index * 0.1 }}
                          whileHover={{ scale: 1.02, y: -5 }}
                          className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6 border border-gray-200 dark:border-gray-700 hover:shadow-2xl transition-all duration-300"
                        >
                          <div className="flex items-start gap-4 mb-4">
                            <div className={`p-3 bg-gradient-to-br ${colorClass} rounded-xl`}>
                              <Icon className="w-8 h-8 text-white" />
                            </div>
                            <div className="flex-1">
                              <h3 className="text-xl font-bold text-gray-800 dark:text-white mb-1">
                                {project.name}
                              </h3>
                              <p className="text-sm text-gray-500 dark:text-gray-400">
                                {project.description || project.purpose}
                              </p>
                            </div>
                          </div>
                          <div className="space-y-3 mb-6">
                            <div>
                              <p className="text-sm font-semibold text-gray-600 dark:text-gray-300 mb-1">
                                Propósito:
                              </p>
                              <p className="text-gray-700 dark:text-gray-200">
                                {project.purpose}
                              </p>
                            </div>
                            {project.example && (
                              <div>
                                <p className="text-sm font-semibold text-gray-600 dark:text-gray-300 mb-1">
                                  Exemplo:
                                </p>
                                <p className="text-gray-700 dark:text-gray-200">
                                  {project.example}
                                </p>
                              </div>
                            )}
                            <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
                              <div className="flex justify-between text-sm mb-2">
                                <span className="text-gray-600 dark:text-gray-300">
                                  Arrecadado: R$ {project.totalAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                </span>
                                <span className="text-gray-600 dark:text-gray-300">
                                  Meta: R$ {project.targetAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                </span>
                              </div>
                              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                                <div
                                  className="bg-gradient-to-r from-blue-500 to-purple-500 h-2 rounded-full"
                                  style={{ width: `${Math.min((project.totalAmount / project.targetAmount) * 100, 100)}%` }}
                                />
                              </div>
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <motion.button
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              onClick={() => openUploadModal(project.id)}
                              className="flex-1 px-4 py-3 bg-gray-500 hover:bg-gray-600 dark:bg-gray-600 dark:hover:bg-gray-700 text-white rounded-xl font-semibold transition-all duration-300 flex items-center justify-center gap-2 shadow-md hover:shadow-lg"
                            >
                              <FileText className="w-5 h-5" />
                              Arquivo
                            </motion.button>
                            <motion.button
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              onClick={() => handleIssueToken(project)}
                              disabled={
                                !isConnected ||
                                !account ||
                                isWalletLoading ||
                                issuingProjectId === project.id
                              }
                              className="flex-1 px-4 py-3 bg-blue-500 hover:bg-blue-600 dark:bg-blue-600 dark:hover:bg-blue-700 text-white rounded-xl font-semibold transition-all duration-300 flex items-center justify-center gap-2 shadow-md hover:shadow-lg disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                              {issuingProjectId === project.id ? (
                                <>
                                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                  Emitindo...
                                </>
                              ) : (
                                <>
                                  Emitir {project.name}
                                  <ArrowRight className="w-5 h-5" />
                                </>
                              )}
                            </motion.button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}

                {/* Seção de MPTs na mesma aba de Projetos */}
                <div className="mt-10 pt-8 border-t-2 border-gray-200 dark:border-gray-700">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
                      <Layers className="w-6 h-6 text-purple-500" />
                      Multi-Purpose Tokens (MPTs)
                    </h3>
                    <div className="flex gap-2">
                      <button
                        onClick={fetchMptIssuances}
                        disabled={loadingMptIssuances}
                        className="px-3 py-1.5 text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white flex items-center gap-1 disabled:opacity-50"
                      >
                        <RefreshCw className={`w-4 h-4 ${loadingMptIssuances ? 'animate-spin' : ''}`} />
                        Atualizar
                      </button>
                      <Link
                        href="/admin/mpt"
                        className="px-4 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm font-semibold flex items-center gap-1"
                      >
                        <Plus className="w-4 h-4" />
                        Criar MPT
                      </Link>
                    </div>
                  </div>

                  {loadingMptIssuances ? (
                    <div className="text-center py-8">
                      <div className="w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                      <p className="text-gray-600 dark:text-gray-300 text-sm">Carregando MPTs...</p>
                    </div>
                  ) : mptIssuances.length === 0 ? (
                    <div className="bg-purple-50 dark:bg-purple-900/20 rounded-xl p-6 text-center border border-purple-200 dark:border-purple-800">
                      <Layers className="w-10 h-10 mx-auto mb-2 text-purple-400" />
                      <p className="text-purple-700 dark:text-purple-300">
                        Nenhum MPT emitido ainda.
                      </p>
                      <Link
                        href="/admin/mpt"
                        className="inline-flex items-center gap-1 mt-2 text-sm text-purple-600 dark:text-purple-400 hover:underline"
                      >
                        <Plus className="w-4 h-4" />
                        Criar primeiro MPT
                      </Link>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {mptIssuances.map((mpt, index) => (
                        <motion.div
                          key={mpt.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: index * 0.05 }}
                          className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-purple-200 dark:border-purple-800 hover:shadow-lg transition-all"
                        >
                          <div className="flex items-start gap-3">
                            <div className="p-2 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-lg">
                              <Layers className="w-5 h-5 text-white" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <h4 className="font-semibold text-gray-800 dark:text-white truncate">
                                {mpt.name || mpt.symbol || 'Token sem nome'}
                              </h4>
                              <p className="text-xs text-gray-500 dark:text-gray-400 font-mono truncate">
                                {mpt.xrplIssuanceId?.slice(0, 16) || 'ID pendente'}...
                              </p>
                            </div>
                            <span className={`px-2 py-0.5 text-xs font-semibold rounded ${mpt.status === 'ACTIVE' || mpt.status === 'MINTED'
                              ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                              : 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400'
                              }`}>
                              {mpt.status}
                            </span>
                          </div>

                          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-gray-500 dark:text-gray-400">Rede:</span>
                              <span className="ml-1 font-medium text-gray-700 dark:text-gray-300 uppercase">
                                {mpt.network}
                              </span>
                            </div>
                            <div>
                              <span className="text-gray-500 dark:text-gray-400">Tipo:</span>
                              <span className="ml-1 font-medium text-gray-700 dark:text-gray-300">
                                {mpt.type}
                              </span>
                            </div>
                          </div>

                          <div className="mt-3 flex gap-2">
                            {mpt.explorerUrls?.tx && (
                              <a
                                href={mpt.explorerUrls.tx}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 px-2 py-1.5 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 rounded-lg text-xs font-medium flex items-center justify-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                Explorer
                              </a>
                            )}
                            <Link
                              href="/admin/mpt"
                              className="flex-1 px-2 py-1.5 bg-purple-100 dark:bg-purple-900/30 hover:bg-purple-200 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-300 rounded-lg text-xs font-medium flex items-center justify-center gap-1"
                            >
                              <Send className="w-3 h-3" />
                              Transferir
                            </Link>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Conteúdo da aba Investimentos */}
            {adminTab === 'investments' && (
              <div>
                {loadingAdminInvestments ? (
                  <div className="text-center py-12">
                    <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                    <p className="text-gray-600 dark:text-gray-300">Carregando investimentos...</p>
                  </div>
                ) : adminInvestments.length === 0 ? (
                  <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-12 text-center border border-gray-200 dark:border-gray-700">
                    <p className="text-gray-600 dark:text-gray-300 text-lg">
                      Nenhum investimento encontrado.
                    </p>
                  </div>
                ) : (
                  <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="bg-gray-50 dark:bg-gray-700">
                          <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                              Projeto
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                              Investidor
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                              Valor (R$)
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                              XRP
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                              Status
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                              Data
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                              Ações
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                          {adminInvestments.map((investment) => (
                            <tr key={investment.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-sm font-medium text-gray-900 dark:text-white">
                                  {investment.project?.name || 'N/A'}
                                </div>
                                <div className="text-xs text-gray-500 dark:text-gray-400">
                                  {investment.project?.type || ''}
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-sm text-gray-900 dark:text-white">
                                  {investment.user?.name || 'N/A'}
                                </div>
                                <div className="text-xs text-gray-500 dark:text-gray-400 font-mono">
                                  {investment.user?.walletAddress
                                    ? `${investment.user.walletAddress.slice(0, 8)}...${investment.user.walletAddress.slice(-6)}`
                                    : 'N/A'}
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                                R$ {investment.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                                {investment.xrpAmount
                                  ? `${investment.xrpAmount.toFixed(2)} XRP`
                                  : 'N/A'}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span className={`px-2 py-1 text-xs font-semibold rounded-full ${investment.status === 'published'
                                  ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400'
                                  : investment.status === 'denied' || investment.status === 'cancelled'
                                    ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400'
                                    : investment.status === 'confirmed'
                                      ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400'
                                      : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400'
                                  }`}>
                                  {investment.status === 'published' ? 'Publicado' :
                                    investment.status === 'denied' ? 'Negado' :
                                      investment.status === 'cancelled' ? 'Cancelado' :
                                        investment.status === 'confirmed' ? 'Confirmado' :
                                          'Pendente'}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                                {new Date(investment.createdAt).toLocaleDateString('pt-BR')}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                                <div className="flex gap-2">
                                  {investment.status !== 'published' && investment.status !== 'denied' && (
                                    <>
                                      <motion.button
                                        whileHover={{ scale: 1.05 }}
                                        whileTap={{ scale: 0.95 }}
                                        onClick={() => handleUpdateInvestmentStatus(investment.id, 'published')}
                                        className="px-3 py-1 bg-green-500 hover:bg-green-600 text-white rounded-lg text-xs font-semibold transition-all duration-300"
                                      >
                                        Publicar
                                      </motion.button>
                                      <motion.button
                                        whileHover={{ scale: 1.05 }}
                                        whileTap={{ scale: 0.95 }}
                                        onClick={() => handleUpdateInvestmentStatus(investment.id, 'denied')}
                                        className="px-3 py-1 bg-red-500 hover:bg-red-600 text-white rounded-lg text-xs font-semibold transition-all duration-300"
                                      >
                                        Negar
                                      </motion.button>
                                    </>
                                  )}
                                  {investment.status === 'published' && (
                                    <motion.button
                                      whileHover={{ scale: 1.05 }}
                                      whileTap={{ scale: 0.95 }}
                                      onClick={() => handleUpdateInvestmentStatus(investment.id, 'cancelled')}
                                      className="px-3 py-1 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-semibold transition-all duration-300"
                                    >
                                      Cancelar
                                    </motion.button>
                                  )}
                                  {investment.txHash && (
                                    <a
                                      href={`https://testnet.xrpl.org/transactions/${investment.txHash}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-xs font-semibold transition-all duration-300 inline-block"
                                    >
                                      Ver TX
                                    </a>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Conteúdo da aba MPTs Emitidos */}
            {adminTab === 'mpts' && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
                    <Layers className="w-6 h-6" />
                    MPTs Emitidos ({mptIssuances.length})
                  </h3>
                  <div className="flex gap-2">
                    <button
                      onClick={fetchMptIssuances}
                      disabled={loadingMptIssuances}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold flex items-center gap-2 disabled:opacity-50 transition-all"
                    >
                      {loadingMptIssuances ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        'Atualizar'
                      )}
                    </button>
                    <Link
                      href="/admin/mpt"
                      className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-semibold flex items-center gap-2 transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      Criar Novo MPT
                    </Link>
                  </div>
                </div>

                {loadingMptIssuances ? (
                  <div className="text-center py-12">
                    <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                    <p className="text-gray-600 dark:text-gray-300">Carregando MPTs emitidos...</p>
                  </div>
                ) : mptIssuances.length === 0 ? (
                  <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-12 text-center border border-gray-200 dark:border-gray-700">
                    <Layers className="w-16 h-16 mx-auto mb-4 text-gray-400 dark:text-gray-500" />
                    <p className="text-gray-600 dark:text-gray-300 text-lg mb-4">
                      Nenhum MPT emitido ainda.
                    </p>
                    <Link
                      href="/admin/mpt"
                      className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold transition-all"
                    >
                      <Sparkles className="w-5 h-5" />
                      Criar Primeiro MPT
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {mptIssuances.map((mpt, index) => {
                      const Icon = typeIcons[mpt.type as keyof typeof typeIcons] || Coins;
                      const colorClass = typeColors[mpt.type as keyof typeof typeColors] || 'from-blue-400 to-blue-600';

                      return (
                        <motion.div
                          key={mpt.id}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.5, delay: index * 0.05 }}
                          className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6 border border-gray-200 dark:border-gray-700 hover:shadow-2xl hover:border-blue-300 dark:hover:border-blue-600 transition-all duration-300"
                        >
                          <div className="flex items-start gap-4 mb-4">
                            <div className={`p-3 bg-gradient-to-br ${colorClass} rounded-xl`}>
                              <Icon className="w-8 h-8 text-white" />
                            </div>
                            <div className="flex-1">
                              <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-1">
                                {mpt.name || mpt.symbol}
                              </h3>
                              <p className="text-sm text-gray-500 dark:text-gray-400">
                                {mpt.symbol} • {mpt.type}
                              </p>
                            </div>
                            <span className={`px-2 py-1 text-xs font-semibold rounded-full ${mpt.status === 'ACTIVE' || mpt.status === 'CREATED'
                              ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400'
                              : mpt.status === 'PAUSED'
                                ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400'
                                : 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                              }`}>
                              {mpt.status}
                            </span>
                          </div>

                          {/* ID e TX Hash clicáveis */}
                          <div className="space-y-2 mb-4">
                            {mpt.xrplIssuanceId && (
                              <div className="flex items-center gap-2 text-sm">
                                <span className="text-gray-500 dark:text-gray-400 font-medium">ID:</span>
                                <a
                                  href={mpt.explorerUrls?.mpt}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 truncate"
                                >
                                  {mpt.xrplIssuanceId.slice(0, 16)}...
                                  <ExternalLink className="w-3 h-3 flex-shrink-0" />
                                </a>
                              </div>
                            )}
                            {mpt.issuanceTxHash && (
                              <div className="flex items-center gap-2 text-sm">
                                <span className="text-gray-500 dark:text-gray-400 font-medium">TX:</span>
                                <a
                                  href={mpt.explorerUrls?.tx}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 truncate"
                                >
                                  {mpt.issuanceTxHash.slice(0, 16)}...
                                  <ExternalLink className="w-3 h-3 flex-shrink-0" />
                                </a>
                              </div>
                            )}
                          </div>

                          {/* Informações */}
                          <div className="flex flex-wrap gap-2 mb-4">
                            <span className="px-2 py-1 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded text-xs">
                              Max: {mpt.maximumAmount}
                            </span>
                            <span className="px-2 py-1 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded text-xs">
                              Decimais: {mpt.decimals}
                            </span>
                            <span className="px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded text-xs">
                              {mpt.network.toUpperCase()}
                            </span>
                          </div>

                          {/* Carteira Emissora */}
                          {mpt.issuerWallet && (
                            <div className="text-xs text-gray-500 dark:text-gray-400 mb-4 border-t border-gray-200 dark:border-gray-700 pt-3">
                              <span className="font-medium">Emissor:</span>{' '}
                              <a
                                href={mpt.explorerUrls?.issuer}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                              >
                                {mpt.issuerWallet.label} ({mpt.issuerWallet.address?.slice(0, 8) || 'N/A'}...)
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          )}

                          {/* Ações */}
                          <div className="flex gap-2">
                            {mpt.explorerUrls?.mpt && (
                              <a
                                href={mpt.explorerUrls.mpt}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 px-4 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all"
                              >
                                <ExternalLink className="w-4 h-4" />
                                Ver no Explorer
                              </a>
                            )}
                            <Link
                              href="/admin/mpt"
                              className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all"
                            >
                              Transferir
                              <ArrowRight className="w-4 h-4" />
                            </Link>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}

        {/* Modal de Criar Novo Investimento */}
        {showCreateModal && (
          <div className="fixed inset-0 bg-black/50 dark:bg-black/70 flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
            >
              <div className="sticky top-0 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 p-6 flex justify-between items-center">
                <h2 className="text-2xl font-bold text-gray-800 dark:text-white">
                  Criar Novo Investimento
                </h2>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition"
                >
                  <X className="w-6 h-6 text-gray-600 dark:text-gray-300" />
                </button>
              </div>

              <form onSubmit={handleCreateProject} className="p-6 space-y-6">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                    Nome do Projeto *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Ex: LAND-MPT"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                    Tipo *
                  </label>
                  <select
                    required
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="LAND">LAND - Tokenização de Terrenos</option>
                    <option value="BUILD">BUILD - Financiamento de Construção</option>
                    <option value="REV">REV - Direitos de Receita</option>
                    <option value="COL">COL - Representação de Colateral</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                    Descrição
                  </label>
                  <input
                    type="text"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Ex: Fractionalized land parcel"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                    Propósito *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.purpose}
                    onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Ex: Tokenização de terrenos"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                    Exemplo
                  </label>
                  <input
                    type="text"
                    value={formData.example}
                    onChange={(e) => setFormData({ ...formData, example: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Ex: 1 token = 1 m²"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                      Valor Mínimo (R$) *
                    </label>
                    <input
                      type="number"
                      required
                      step="0.01"
                      min="0"
                      value={formData.minAmount}
                      onChange={(e) => setFormData({ ...formData, minAmount: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="100.00"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                      Valor Máximo (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.maxAmount}
                      onChange={(e) => setFormData({ ...formData, maxAmount: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="10000.00"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                      Meta (R$) *
                    </label>
                    <input
                      type="number"
                      required
                      step="0.01"
                      min="0"
                      value={formData.targetAmount}
                      onChange={(e) => setFormData({ ...formData, targetAmount: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="500000.00"
                    />
                  </div>
                </div>

                <div className="flex gap-4 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="flex-1 px-6 py-3 bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-white rounded-xl font-semibold hover:bg-gray-300 dark:hover:bg-gray-600 transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isCreating}
                    className="flex-1 px-6 py-3 bg-gradient-to-r from-green-600 to-green-700 dark:from-green-500 dark:to-green-600 text-white rounded-xl font-semibold hover:shadow-lg transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isCreating ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Criando...
                      </>
                    ) : (
                      <>
                        <Plus className="w-5 h-5" />
                        Criar Projeto
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {/* Modal de Upload de Arquivo */}
        {showUploadModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-w-md w-full p-6"
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
                  <Upload className="w-6 h-6" />
                  Enviar Arquivo
                </h2>
                <button
                  onClick={() => {
                    setShowUploadModal(false);
                    setUploadFile(null);
                    setUploadDescription('');
                    setSelectedProjectForUpload(null);
                  }}
                  className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-gray-500 dark:text-gray-400" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleUploadFile();
                }}
                className="space-y-4"
              >
                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                    Arquivo
                  </label>
                  <input
                    type="file"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.jpg,.jpeg,.png,.gif,.txt,.csv,.json,.xml,.kml,.kmz"
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Formatos permitidos: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, ZIP, RAR, imagens, texto, CSV, JSON, XML, KML, KMZ (máx. 50MB)
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                    Descrição (opcional)
                  </label>
                  <textarea
                    value={uploadDescription}
                    onChange={(e) => setUploadDescription(e.target.value)}
                    rows={3}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Descreva o conteúdo do arquivo..."
                  />
                </div>

                {uploadFile && (
                  <div className="p-3 bg-gray-50 dark:bg-gray-900 rounded-lg">
                    <p className="text-sm font-medium text-gray-800 dark:text-white">
                      {uploadFile.name}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {(uploadFile.size / 1024 / 1024).toFixed(2)} MB
                    </p>
                  </div>
                )}

                <div className="flex gap-4 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setShowUploadModal(false);
                      setUploadFile(null);
                      setUploadDescription('');
                      setSelectedProjectForUpload(null);
                    }}
                    className="flex-1 px-6 py-3 bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-white rounded-xl font-semibold hover:bg-gray-300 dark:hover:bg-gray-600 transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={uploadingFile || !uploadFile}
                    className="flex-1 px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 dark:from-blue-500 dark:to-blue-600 text-white rounded-xl font-semibold hover:shadow-lg transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {uploadingFile ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Enviando...
                      </>
                    ) : (
                      <>
                        <Upload className="w-5 h-5" />
                        Enviar
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </div>
    </main>
  );
}
