import React, { useState } from 'react';
import { getStoredToken } from '../services/authService';
import { API_URL } from '../config';

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  active?: boolean;
}

interface UserFormProps {
  user?: User | null; // Usuário para edição (opcional)
  onSuccess?: () => void;
  onCancel?: () => void;
}

const UserForm: React.FC<UserFormProps> = ({ user, onSuccess, onCancel }) => {
  const isEditing = !!user;
  const [formData, setFormData] = useState({
    email: user?.email || '',
    password: '',
    confirmPassword: '',
    name: user?.name || '',
    role: user?.role || 'user',
    active: user?.active !== undefined ? user.active : true
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const abortControllerRef = React.useRef<AbortController | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess(false);

    // Validações
    if (!formData.email || !formData.name) {
      setError('Email e nome são obrigatórios');
      return;
    }

    // Validar senha apenas se estiver criando novo usuário ou se foi preenchida
    if (!isEditing && !formData.password) {
      setError('Senha é obrigatória para novos usuários');
      return;
    }

    if (formData.password && formData.password !== formData.confirmPassword) {
      setError('As senhas não coincidem');
      return;
    }

    if (formData.password && formData.password.length < 8) {
      setError('A senha deve ter no mínimo 8 caracteres');
      return;
    }

    // Validar formato de email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email)) {
      setError('Email inválido');
      return;
    }

    setLoading(true);

    try {
      const token = getStoredToken();
      if (!token) {
        setError('Você precisa estar autenticado');
        setLoading(false);
        return;
      }

      if (isEditing) {
        // Atualizar usuário existente
        const updateData: any = {
          email: formData.email,
          name: formData.name,
          role: formData.role,
          active: formData.active
        };

        // Incluir senha apenas se foi preenchida
        if (formData.password) {
          updateData.password = formData.password;
        }

        const response = await fetch(`${API_URL}/auth/users/${user!.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify(updateData)
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Erro ao atualizar usuário');
        }

        setSuccess(true);
        if (onSuccess) {
          setTimeout(() => {
            onSuccess();
          }, 1500);
        }
      } else {
        // Criar novo usuário
        console.log('Enviando requisição para criar usuário:', {
          email: formData.email,
          name: formData.name,
          role: formData.role
        });

        // Cancelar requisição anterior se existir
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
        }

        // Criar um AbortController para timeout
        // Aumentado para 90 segundos devido à latência do AWS RDS
        const controller = new AbortController();
        abortControllerRef.current = controller;
        const timeoutId = setTimeout(() => {
          console.warn('UserForm: Timeout atingido, cancelando requisição...');
          controller.abort();
        }, 90000); // 90 segundos

        let response: Response;
        try {

          response = await fetch(`${API_URL}/auth/users`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
              email: formData.email,
              password: formData.password,
              name: formData.name,
              role: formData.role
            }),
            signal: controller.signal
          });

          clearTimeout(timeoutId);
        } catch (fetchError: any) {
          clearTimeout(timeoutId);
          // Se foi cancelado por uma nova requisição, não tratar como erro
          if (fetchError.name === 'AbortError' && abortControllerRef.current !== controller) {
            console.log('UserForm: Requisição cancelada por nova chamada');
            return;
          }
          console.error('Erro na requisição fetch:', fetchError);
          if (fetchError.name === 'AbortError') {
            throw new Error('Tempo de espera esgotado. A conexão com o banco de dados AWS pode estar lenta. Tente novamente.');
          }
          throw new Error('Erro de conexão. Verifique se o servidor está rodando.');
        }

        console.log('Resposta recebida:', response.status, response.statusText);
        console.log('Headers da resposta:', {
          'content-type': response.headers.get('content-type'),
          'content-length': response.headers.get('content-length')
        });

        // Verificar se a resposta tem conteúdo antes de fazer parse
        const contentType = response.headers.get('content-type');
        let data: any = {};
        
        try {
          const text = await response.text();
          console.log('Texto da resposta (primeiros 500 chars):', text.substring(0, 500));
          
          if (text && text.trim()) {
            if (contentType && contentType.includes('application/json')) {
              data = JSON.parse(text);
            } else {
              // Tentar fazer parse mesmo que não seja JSON
              try {
                data = JSON.parse(text);
              } catch {
                // Se não for JSON, usar o texto como mensagem de erro
                data = { error: text || `Erro do servidor (${response.status})` };
              }
            }
          }
        } catch (parseError: any) {
          console.error('Erro ao fazer parse da resposta:', parseError);
          // Se não conseguir fazer parse, criar uma mensagem de erro baseada no status
          if (response.status === 401) {
            data = { error: 'Não autorizado. Faça login novamente.' };
          } else if (response.status === 403) {
            data = { error: 'Acesso negado. Você não tem permissão para esta ação.' };
          } else if (response.status === 500) {
            data = { error: 'Erro interno do servidor. Tente novamente mais tarde.' };
          } else {
            data = { error: `Erro ao criar usuário (${response.status})` };
          }
        }

        console.log('Dados da resposta:', data);

        if (!response.ok) {
          console.error('Erro na resposta:', data);
          const errorMessage = data.error || data.details || data.message || `Erro ao criar usuário (${response.status})`;
          
          // Se for erro de autenticação, redirecionar para login
          if (response.status === 401 || response.status === 403) {
            // Limpar token e redirecionar
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            throw new Error('Sessão expirada. Por favor, faça login novamente.');
          }
          
          throw new Error(errorMessage);
        }

        console.log('Usuário criado com sucesso!');
        setSuccess(true);
        setFormData({
          email: '',
          password: '',
          confirmPassword: '',
          name: '',
          role: 'user',
          active: true
        });

        if (onSuccess) {
          setTimeout(() => {
            onSuccess();
          }, 1500);
        }
      }
    } catch (err: any) {
      console.error('Erro ao processar formulário:', err);
      console.error('Detalhes do erro:', err.message, err.stack);
      setError(err.message || `Erro ao ${isEditing ? 'atualizar' : 'criar'} usuário. Tente novamente.`);
    } finally {
      setLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value = e.target.type === 'checkbox' 
      ? (e.target as HTMLInputElement).checked 
      : e.target.value;
    
    setFormData({
      ...formData,
      [e.target.name]: value
    });
    setError('');
    setSuccess(false);
  };

  return (
    <div className="bg-white rounded-2xl shadow-lg p-6 border border-slate-200">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-900 mb-2">
          {isEditing ? 'Editar Usuário' : 'Criar Novo Usuário'}
        </h2>
        <p className="text-slate-500 text-sm">
          {isEditing ? 'Atualize os dados do usuário' : 'Preencha os dados para criar um novo usuário no sistema'}
        </p>
      </div>

      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {success && (
        <div className="mb-4 bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg text-sm">
          ✓ Usuário {isEditing ? 'atualizado' : 'criado'} com sucesso!
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="name" className="block text-sm font-semibold text-slate-700 mb-2">
            Nome Completo <span className="text-red-500">*</span>
          </label>
          <input
            id="name"
            name="name"
            type="text"
            value={formData.name}
            onChange={handleChange}
            required
            className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282] transition-all"
            placeholder="Digite o nome completo"
          />
        </div>

        <div>
          <label htmlFor="email" className="block text-sm font-semibold text-slate-700 mb-2">
            Email <span className="text-red-500">*</span>
          </label>
          <input
            id="email"
            name="email"
            type="email"
            value={formData.email}
            onChange={handleChange}
            required
            className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282] transition-all"
            placeholder="usuario@exemplo.com"
          />
        </div>

        <div>
          <label htmlFor="role" className="block text-sm font-semibold text-slate-700 mb-2">
            Perfil <span className="text-red-500">*</span>
          </label>
          <select
            id="role"
            name="role"
            value={formData.role}
            onChange={handleChange}
            required
            className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282] transition-all bg-white"
          >
            <option value="user">Usuário</option>
            <option value="admin">Administrador</option>
          </select>
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-semibold text-slate-700 mb-2">
            {isEditing ? 'Nova Senha' : 'Senha'} {!isEditing && <span className="text-red-500">*</span>}
          </label>
          <input
            id="password"
            name="password"
            type="password"
            value={formData.password}
            onChange={handleChange}
            required={!isEditing}
            minLength={8}
            className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282] transition-all"
            placeholder={isEditing ? "Deixe em branco para manter a senha atual" : "Mínimo 8 caracteres"}
          />
          <p className="mt-1 text-xs text-slate-500">
            {isEditing ? 'Deixe em branco para manter a senha atual' : 'Mínimo 8 caracteres'}
          </p>
        </div>

        {(!isEditing || formData.password) && (
          <div>
            <label htmlFor="confirmPassword" className="block text-sm font-semibold text-slate-700 mb-2">
              Confirmar Senha {!isEditing && <span className="text-red-500">*</span>}
            </label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              value={formData.confirmPassword}
              onChange={handleChange}
              required={!isEditing || !!formData.password}
              minLength={8}
              className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282] transition-all"
              placeholder="Digite a senha novamente"
            />
          </div>
        )}

        {isEditing && (
          <div>
            <label htmlFor="active" className="flex items-center gap-3 cursor-pointer">
              <input
                id="active"
                name="active"
                type="checkbox"
                checked={formData.active}
                onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                className="w-5 h-5 text-[#2c5282] border-slate-300 rounded focus:ring-[#2c5282]"
              />
              <span className="text-sm font-semibold text-slate-700">Usuário Ativo</span>
            </label>
          </div>
        )}

        <div className="flex gap-3 pt-4">
          <button
            type="submit"
            disabled={loading}
            className="flex-1 bg-[#2c5282] text-white py-3 rounded-lg font-bold hover:bg-[#2a4f7a] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
          >
            {loading ? (isEditing ? 'Atualizando...' : 'Criando...') : (isEditing ? 'Atualizar Usuário' : 'Criar Usuário')}
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="px-6 py-3 border border-slate-300 text-slate-700 rounded-lg font-bold hover:bg-slate-50 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancelar
            </button>
          )}
        </div>
      </form>
    </div>
  );
};

export default UserForm;
