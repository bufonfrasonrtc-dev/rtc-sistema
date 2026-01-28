import React, { useState, useEffect } from 'react';
import { getStoredToken } from '../services/authService';
import { API_URL } from '../config';

interface DescricaoReduzida {
  descricao_reduzida: string;
  count: number;
}

interface DescricaoReduzidaPreferencesModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  descricoesReduzidas: DescricaoReduzida[];
  pendingNcmsCount: number;
  onSave: () => void;
}

const DescricaoReduzidaPreferencesModal: React.FC<DescricaoReduzidaPreferencesModalProps> = ({
  isOpen,
  onClose,
  companyId,
  descricoesReduzidas,
  pendingNcmsCount,
  onSave
}) => {
  const [selectedDescricoes, setSelectedDescricoes] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      // Resetar seleção quando modal abrir
      setSelectedDescricoes(new Set());
      setError('');
    }
  }, [isOpen]);

  const toggleDescricao = (descricao: string) => {
    const newSelected = new Set(selectedDescricoes);
    if (newSelected.has(descricao)) {
      newSelected.delete(descricao);
    } else {
      newSelected.add(descricao);
    }
    setSelectedDescricoes(newSelected);
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');

    try {
      const token = getStoredToken();
      if (!token) {
        setError('Você precisa estar autenticado');
        setSaving(false);
        return;
      }

      // Salvar preferências e aplicar
      const response = await fetch(`${API_URL}/products/save-preferences-and-apply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          companyId,
          selectedDescricoesReduzidas: Array.from(selectedDescricoes)
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao salvar preferências');
      }

      const data = await response.json();
      console.log('✅ Preferências salvas e validação finalizada:', data);

      // Chamar callback para recarregar produtos
      onSave();
      onClose();
    } catch (err: any) {
      console.error('❌ Erro ao salvar preferências:', err);
      setError('Erro ao salvar preferências: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl shadow-xl max-w-3xl w-full mx-4 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-2xl font-bold text-slate-800">
            Selecionar Descrições Compatíveis
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Marque as descrições reduzidas compatíveis com a atividade da empresa.
            {pendingNcmsCount > 0 && (
              <span className="font-semibold text-blue-600 ml-1">
                {pendingNcmsCount} NCM(s) pendente(s) aguardando confirmação
              </span>
            )}
          </p>
          <p className="text-xs text-slate-500 mt-2 italic">
            ⚠️ Por segurança, mesmo quando há apenas 1 match encontrado, é necessário confirmar antes de aplicar.
          </p>
        </div>

        {/* Content */}
        <div className="px-6 py-4 overflow-y-auto flex-1">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-4">
              {error}
            </div>
          )}

          {descricoesReduzidas.length === 0 ? (
            <p className="text-slate-500 text-center py-8">
              Nenhuma descrição reduzida encontrada.
            </p>
          ) : (
            <div className="space-y-2">
              {descricoesReduzidas.map((item, index) => (
                <label
                  key={index}
                  className="flex items-start p-3 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={selectedDescricoes.has(item.descricao_reduzida)}
                    onChange={() => toggleDescricao(item.descricao_reduzida)}
                    className="mt-1 mr-3 w-5 h-5 text-blue-600 border-slate-300 rounded focus:ring-blue-500"
                  />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-slate-800">
                      {item.descricao_reduzida}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Aparece em {item.count} candidato(s)
                    </p>
                  </div>
                </label>
              ))}
            </div>
          )}

          {selectedDescricoes.size === 0 && (
            <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
              <p className="text-sm text-yellow-800">
                ⚠️ Nenhuma descrição selecionada. Os NCMs pendentes receberão a tributação padrão (Regra A).
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between">
          <div className="text-sm text-slate-600">
            {selectedDescricoes.size > 0 ? (
              <span className="font-semibold text-blue-600">
                {selectedDescricoes.size} descrição(ões) selecionada(s)
              </span>
            ) : (
              <span>Nenhuma descrição selecionada</span>
            )}
          </div>
          <div className="flex gap-3">
            <button
              onClick={onClose}
              disabled={saving}
              className="px-6 py-2 border border-slate-300 text-slate-700 rounded-lg font-semibold hover:bg-slate-50 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancelar
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {saving ? (
                <>
                  <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  Salvando...
                </>
              ) : (
                <>
                  Salvar e Continuar
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DescricaoReduzidaPreferencesModal;
