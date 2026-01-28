import React, { useState, useEffect } from 'react';
import { API_URL } from '../config';

interface LoginProps {
  onLogin: (token: string, user: any) => void;
}

const Login: React.FC<LoginProps> = ({ onLogin }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [backendStatus, setBackendStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const [showRegister, setShowRegister] = useState(false);
  const [registerData, setRegisterData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [registerError, setRegisterError] = useState('');
  const [registerLoading, setRegisterLoading] = useState(false);
  const [registerSuccess, setRegisterSuccess] = useState(false);

  // Verificar conexão com backend ao montar o componente
  useEffect(() => {
    const checkBackend = async () => {
      try {
        // Primeiro, verificar se o servidor está rodando (endpoint mais rápido)
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2000); // Timeout de 2 segundos
        
        // Tentar ping primeiro (mais rápido) - endpoint simples que não depende do banco
        try {
          const pingResponse = await fetch(`${API_URL}/ping`, {
            method: 'GET',
            signal: controller.signal
          });
          
          clearTimeout(timeoutId);
          
          if (pingResponse.ok) {
            // Servidor está rodando, agora verificar health completo
            setBackendStatus('online');
            setError(''); // Limpar erro se backend estiver online
            return;
          }
        } catch (pingErr: any) {
          // Se ping falhar, tentar health check completo
          clearTimeout(timeoutId);
          
          // Se for erro de conexão, já considerar offline
          if (pingErr.name === 'AbortError' || 
              pingErr.message?.includes('Failed to fetch') || 
              pingErr.message?.includes('NetworkError') ||
              pingErr.message?.includes('ERR_CONNECTION_REFUSED')) {
            setBackendStatus('offline');
            return;
          }
        }
        
        // Se ping não funcionou, tentar health check completo
        const healthController = new AbortController();
        const healthTimeoutId = setTimeout(() => healthController.abort(), 3000);
        
        try {
          const response = await fetch(`${API_URL}/health`, {
            method: 'GET',
            signal: healthController.signal
          });
          
          clearTimeout(healthTimeoutId);
          
          if (response.ok) {
            const data = await response.json();
            // Se o servidor está online (mesmo que o banco tenha problemas), considerar online
            if (data.server === 'online' || data.status === 'ok' || data.status === 'partial') {
              setBackendStatus('online');
              setError(''); // Limpar erro se backend estiver online
            } else {
              setBackendStatus('offline');
            }
          } else {
            setBackendStatus('offline');
          }
        } catch (healthErr: any) {
          clearTimeout(healthTimeoutId);
          // Erro de conexão - backend não está rodando
          setBackendStatus('offline');
        }
      } catch (err: any) {
        // Se ambos falharem, considerar offline
        setBackendStatus('offline');
      }
    };

    checkBackend();
    // Verificar novamente a cada 10 segundos
    const interval = setInterval(checkBackend, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });

      // Verificar se conseguiu fazer a requisição
      if (!response) {
        throw new Error('Não foi possível conectar ao servidor. Verifique se o backend está rodando na porta 3001.');
      }

      // Tentar parsear JSON
      let data;
      try {
        data = await response.json();
      } catch (parseError) {
        throw new Error('Resposta inválida do servidor. Verifique se o backend está funcionando corretamente.');
      }

      if (!response.ok) {
        throw new Error(data.error || 'Erro ao fazer login');
      }

      // Salvar token e usuário
      localStorage.setItem('authToken', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      
      onLogin(data.token, data.user);
    } catch (err: any) {
      // Mensagens de erro mais específicas
      if (err.message.includes('Failed to fetch') || err.message.includes('NetworkError')) {
        setError('Não foi possível conectar ao servidor. Verifique se o backend está rodando na porta 3001.');
      } else if (err.message.includes('fetch')) {
        setError('Erro de conexão. Verifique se o servidor backend está ativo.');
      } else {
        setError(err.message || 'Erro ao fazer login. Verifique suas credenciais.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegisterError('');
    setRegisterSuccess(false);

    // Validações
    if (!registerData.email || !registerData.password || !registerData.name) {
      setRegisterError('Todos os campos obrigatórios devem ser preenchidos');
      return;
    }

    if (registerData.password !== registerData.confirmPassword) {
      setRegisterError('As senhas não coincidem');
      return;
    }

    if (registerData.password.length < 8) {
      setRegisterError('A senha deve ter no mínimo 8 caracteres');
      return;
    }

    // Validar formato de email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(registerData.email)) {
      setRegisterError('Email inválido');
      return;
    }

    setRegisterLoading(true);

    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: registerData.email,
          password: registerData.password,
          name: registerData.name
        })
      });

      if (!response) {
        throw new Error('Não foi possível conectar ao servidor.');
      }

      let data;
      try {
        data = await response.json();
      } catch (parseError) {
        throw new Error('Resposta inválida do servidor.');
      }

      if (!response.ok) {
        throw new Error(data.error || 'Erro ao criar usuário');
      }

      setRegisterSuccess(true);
      setRegisterData({
        name: '',
        email: '',
        password: '',
        confirmPassword: ''
      });

      // Fechar modal após 2 segundos e mostrar mensagem
      setTimeout(() => {
        setShowRegister(false);
        setRegisterSuccess(false);
      }, 2000);
    } catch (err: any) {
      if (err.message.includes('Failed to fetch') || err.message.includes('NetworkError')) {
        setRegisterError('Não foi possível conectar ao servidor. Verifique se o backend está rodando.');
      } else {
        setRegisterError(err.message || 'Erro ao criar usuário. Tente novamente.');
      }
    } finally {
      setRegisterLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1a2332] via-[#2c5282] to-[#1a2332] flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-[#2c5282] rounded-2xl mb-4">
            <span className="text-3xl">🏢</span>
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 mb-2">
            RTC BUFON & FRASSON
          </h1>
          <p className="text-slate-500 font-medium">
            Reforma Tributária - Planejamento Tributário
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {backendStatus === 'offline' && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              ⚠️ Não foi possível conectar ao servidor. Verifique se o backend está rodando na porta 3001.
              <div className="mt-2 text-xs">
                <strong>Soluções:</strong>
                <ul className="list-disc list-inside mt-1 space-y-1">
                  <li>Execute: <code className="bg-red-100 px-1 rounded">python Iniciar_App.py</code></li>
                  <li>Ou manualmente: <code className="bg-red-100 px-1 rounded">cd backend && npm start</code></li>
                  <li>Verifique: <code className="bg-red-100 px-1 rounded">python verificar_backend.py</code></li>
                </ul>
              </div>
            </div>
          )}
          {error && backendStatus !== 'offline' && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="email" className="block text-sm font-semibold text-slate-700 mb-2">
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282] transition-all"
              placeholder="seu@email.com"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-semibold text-slate-700 mb-2">
              Senha
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282] transition-all"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#2c5282] text-white py-4 rounded-lg font-bold text-lg hover:bg-[#1a4a6e] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg hover:shadow-xl transform hover:scale-[1.02] active:scale-[0.98]"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Entrando...
              </span>
            ) : (
              'Entrar'
            )}
          </button>
        </form>

        <div className="mt-6 pt-6 border-t border-slate-200">
          <button
            type="button"
            onClick={() => setShowRegister(true)}
            className="w-full px-4 py-2 text-[#2c5282] border-2 border-[#2c5282] rounded-lg font-bold hover:bg-[#2c5282] hover:text-white transition-all"
          >
            Criar Novo Usuário
          </button>
        </div>

        <div className="mt-8 text-center text-xs text-slate-400">
          <p>PROJETO BUFON & FRASSON - RTC © 2026</p>
        </div>
      </div>

      {/* Modal de Registro */}
      {showRegister && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl shadow-2xl p-8 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-slate-900">Criar Novo Usuário</h2>
              <button
                onClick={() => {
                  setShowRegister(false);
                  setRegisterError('');
                  setRegisterSuccess(false);
                }}
                className="text-slate-400 hover:text-slate-600 text-2xl font-bold"
              >
                ×
              </button>
            </div>

            {registerSuccess && (
              <div className="mb-4 bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg text-sm">
                ✓ Usuário criado com sucesso! Você pode fazer login agora.
              </div>
            )}

            {registerError && (
              <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {registerError}
              </div>
            )}

            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label htmlFor="register-name" className="block text-sm font-semibold text-slate-700 mb-2">
                  Nome Completo <span className="text-red-500">*</span>
                </label>
                <input
                  id="register-name"
                  type="text"
                  value={registerData.name}
                  onChange={(e) => setRegisterData({ ...registerData, name: e.target.value })}
                  required
                  className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282] transition-all"
                  placeholder="Digite seu nome completo"
                />
              </div>

              <div>
                <label htmlFor="register-email" className="block text-sm font-semibold text-slate-700 mb-2">
                  Email <span className="text-red-500">*</span>
                </label>
                <input
                  id="register-email"
                  type="email"
                  value={registerData.email}
                  onChange={(e) => setRegisterData({ ...registerData, email: e.target.value })}
                  required
                  className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282] transition-all"
                  placeholder="seu@email.com"
                />
              </div>

              <div>
                <label htmlFor="register-password" className="block text-sm font-semibold text-slate-700 mb-2">
                  Senha <span className="text-red-500">*</span>
                </label>
                <input
                  id="register-password"
                  type="password"
                  value={registerData.password}
                  onChange={(e) => setRegisterData({ ...registerData, password: e.target.value })}
                  required
                  minLength={8}
                  className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282] transition-all"
                  placeholder="Mínimo 8 caracteres"
                />
                <p className="mt-1 text-xs text-slate-500">Mínimo 8 caracteres</p>
              </div>

              <div>
                <label htmlFor="register-confirm-password" className="block text-sm font-semibold text-slate-700 mb-2">
                  Confirmar Senha <span className="text-red-500">*</span>
                </label>
                <input
                  id="register-confirm-password"
                  type="password"
                  value={registerData.confirmPassword}
                  onChange={(e) => setRegisterData({ ...registerData, confirmPassword: e.target.value })}
                  required
                  minLength={8}
                  className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282] transition-all"
                  placeholder="Digite a senha novamente"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="submit"
                  disabled={registerLoading}
                  className="flex-1 bg-[#2c5282] text-white py-3 rounded-lg font-bold hover:bg-[#1a4a6e] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
                >
                  {registerLoading ? 'Criando...' : 'Criar Usuário'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowRegister(false);
                    setRegisterError('');
                    setRegisterSuccess(false);
                  }}
                  disabled={registerLoading}
                  className="px-6 py-3 border border-slate-300 text-slate-700 rounded-lg font-bold hover:bg-slate-50 transition-all disabled:opacity-50"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Login;
