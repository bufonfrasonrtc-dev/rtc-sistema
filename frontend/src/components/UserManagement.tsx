import React, { useState, useEffect, useRef } from 'react';
import UserForm from './UserForm';
import { getStoredUser } from '../services/authService';
import { fetchWithAuth } from '../services/awsService';
import { API_URL } from '../config';

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  createdAt: string;
  lastLogin?: string;
  active: boolean;
}

const UserManagement: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [dbStatus, setDbStatus] = useState<any>(null);
  const loadingRef = useRef(false); // Flag para evitar múltiplas chamadas simultâneas

  const currentUser = getStoredUser();

  // Verificar se é admin
  const isAdmin = currentUser?.role === 'admin';

  useEffect(() => {
    if (isAdmin) {
      loadUsers();
      checkDatabaseStatus();
    } else {
      setError('Acesso negado. Apenas administradores podem gerenciar usuários.');
      setLoading(false);
    }
    
    // Cleanup não necessário - fetchWithAuth gerencia isso internamente
  }, [isAdmin]);

  const checkDatabaseStatus = async () => {
    try {
      const response = await fetch(`${API_URL}/health`);
      const data = await response.json();
      // Log para debug
      console.log('Status do banco recebido:', data);
      console.log('Tabelas disponíveis:', data.database?.tables);
      console.log('Tabela users existe?', data.database?.tables?.users);
      setDbStatus(data);
    } catch (err) {
      console.error('Erro ao verificar status do banco:', err);
    }
  };

  const loadUsers = async () => {
    // Evitar múltiplas chamadas simultâneas
    if (loadingRef.current) {
      console.log('UserManagement: Já está carregando, ignorando chamada duplicada...');
      return;
    }

    loadingRef.current = true;
    setLoading(true);
    setError('');
    
    try {
      console.log('UserManagement: Carregando usuários...');
      
      // Usar fetchWithAuth do awsService que já tem todas as otimizações (timeout 15s, retry, cache)
      const response = await fetchWithAuth(`${API_URL}/auth/users`, {}, 2, 15000, true);
      
      console.log('UserManagement: Resposta recebida:', response.status, response.statusText);

      if (!response.ok) {
        // Tentar obter mensagem de erro
        let errorMessage = 'Erro ao carregar usuários';
        try {
          const contentType = response.headers.get('content-type');
          if (contentType && contentType.includes('application/json')) {
            const errorData = await response.json();
            errorMessage = errorData.error || errorData.details || `Erro ${response.status}`;
          } else {
            const text = await response.text();
            errorMessage = text || `Erro ${response.status}: ${response.statusText}`;
          }
        } catch {
          errorMessage = `Erro ${response.status}: ${response.statusText}`;
        }
        
        if (response.status === 401 || response.status === 403) {
          localStorage.removeItem('authToken');
          localStorage.removeItem('user');
          errorMessage = 'Sessão expirada. Faça login novamente.';
        }
        
        throw new Error(errorMessage);
      }

      const data = await response.json();
      console.log('UserManagement: Usuários carregados:', data.length);
      console.log('UserManagement: Dados recebidos:', data);
      setUsers(Array.isArray(data) ? data : []);
      setError(''); // Limpar erro se carregou com sucesso
    } catch (err: any) {
      console.error('UserManagement: Erro ao carregar usuários:', err);
      console.error('UserManagement: Detalhes do erro:', err.message, err.stack);
      // Só mostrar erro se não tiver usuários carregados anteriormente
      if (users.length === 0) {
        setError(err.message || 'Erro ao carregar usuários');
      } else {
        // Se já tem usuários, apenas logar o erro mas não mostrar na tela
        console.warn('UserManagement: Erro ao recarregar, mantendo lista anterior');
      }
    } finally {
      setLoading(false);
      loadingRef.current = false;
    }
  };

  const handleUserCreated = () => {
    setShowForm(false);
    setEditingUser(null);
    loadUsers();
  };

  const handleEdit = (user: User) => {
    setEditingUser(user);
    setShowForm(true);
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingUser(null);
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Nunca';
    const date = new Date(dateString);
    return date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (!isAdmin) {
    return (
      <div className="bg-white rounded-2xl shadow-lg p-8 border border-slate-200">
        <div className="text-center">
          <div className="text-6xl mb-4">🔒</div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Acesso Negado</h2>
          <p className="text-slate-500">Apenas administradores podem gerenciar usuários.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Status do Banco de Dados */}
      {dbStatus && (
        <div className={`rounded-2xl shadow-lg p-6 border ${
          (dbStatus.database?.connected || dbStatus.database === 'connected') 
            ? 'bg-green-50 border-green-200' 
            : 'bg-red-50 border-red-200'
        }`}>
          <div className="flex items-center gap-3 mb-2">
            <span className="text-2xl">{(dbStatus.database?.connected || dbStatus.database === 'connected') ? '✅' : '❌'}</span>
            <h3 className="text-lg font-bold text-slate-900">Status do Banco de Dados</h3>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <span className="text-slate-600">Conexão: </span>
              <span className={`font-bold ${(dbStatus.database?.connected || dbStatus.database === 'connected') ? 'text-green-600' : 'text-red-600'}`}>
                {(dbStatus.database?.connected || dbStatus.database === 'connected') ? 'Conectado' : 'Desconectado'}
              </span>
            </div>
            <div>
              <span className="text-slate-600">Tabela Users: </span>
              <span className={`font-bold ${
                (dbStatus.database?.tables?.users !== undefined && dbStatus.database?.tables?.users !== false) ||
                (dbStatus.database?.tables?.Users !== undefined && dbStatus.database?.tables?.Users !== false)
                  ? 'text-green-600' 
                  : 'text-red-600'
              }`}>
                {(dbStatus.database?.tables?.users !== undefined && dbStatus.database?.tables?.users !== false) ||
                 (dbStatus.database?.tables?.Users !== undefined && dbStatus.database?.tables?.Users !== false)
                  ? 'Existe' 
                  : 'Não existe'}
              </span>
            </div>
            <div>
              <span className="text-slate-600">Host: </span>
              <span className="font-bold text-slate-900">{dbStatus.database?.host || dbStatus.host || 'N/A'}</span>
            </div>
            <div>
              <span className="text-slate-600">Database: </span>
              <span className="font-bold text-slate-900">{dbStatus.database?.database || dbStatus.databaseName || 'N/A'}</span>
            </div>
          </div>
        </div>
      )}

      {/* Botão Criar Usuário */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white rounded-2xl shadow-lg p-6 border border-slate-200">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Gerenciamento de Usuários</h2>
          <p className="text-slate-500 text-sm mt-1">Crie e gerencie usuários do sistema</p>
        </div>
        <button
          onClick={() => {
            if (showForm) {
              handleCancel();
            } else {
              setEditingUser(null);
              setShowForm(true);
            }
          }}
          className="px-8 py-3 bg-[#2c5282] text-white rounded-lg font-bold hover:bg-[#2a4f7a] transition-all shadow-lg hover:shadow-xl flex items-center gap-2 text-base whitespace-nowrap"
        >
          <span className="text-xl">{showForm ? '✕' : '+'}</span>
          <span>{showForm ? 'Cancelar' : 'Criar Novo Usuário'}</span>
        </button>
      </div>

      {/* Formulário de Criação/Edição */}
      {showForm && (
        <UserForm 
          user={editingUser} 
          onSuccess={handleUserCreated} 
          onCancel={handleCancel} 
        />
      )}

      {/* Lista de Usuários */}
      <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex justify-between items-center">
          <div>
            <h3 className="text-xl font-bold text-slate-900">Usuários Cadastrados</h3>
            <p className="text-slate-500 text-sm mt-1">Total: {users.length} usuário(s)</p>
          </div>
          {!showForm && (
            <button
              onClick={() => {
                setEditingUser(null);
                setShowForm(true);
              }}
              className="px-6 py-2 bg-[#2c5282] text-white rounded-lg font-bold hover:bg-[#2a4f7a] transition-all shadow-md flex items-center gap-2"
            >
              <span>+</span>
              <span>Criar Usuário</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2c5282]"></div>
            <p className="mt-4 text-slate-500">Carregando usuários...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center">
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg inline-block">
              {error}
            </div>
          </div>
        ) : users.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            Nenhum usuário cadastrado ainda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Nome</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Email</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Perfil</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Criado em</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Último Login</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Ações</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {users.map((user) => (
                  <tr key={user.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-slate-900">{user.name}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-slate-600">{user.email}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 text-xs font-bold rounded-full ${
                        user.role === 'admin' 
                          ? 'bg-purple-100 text-purple-800' 
                          : 'bg-blue-100 text-blue-800'
                      }`}>
                        {user.role === 'admin' ? 'Administrador' : 'Usuário'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                      {formatDate(user.createdAt)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                      {formatDate(user.lastLogin)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 text-xs font-bold rounded-full ${
                        user.active 
                          ? 'bg-green-100 text-green-800' 
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {user.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <button
                        onClick={() => handleEdit(user)}
                        className="px-4 py-2 bg-blue-50 text-blue-700 rounded-lg font-semibold hover:bg-blue-100 transition-all text-sm flex items-center gap-2"
                      >
                        <span>✏️</span>
                        <span>Editar</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default UserManagement;
