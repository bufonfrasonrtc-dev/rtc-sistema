
import React, { useState } from 'react';
import { MODULES } from '../constants';
import { ModuleId } from '../types';

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
}

interface SidebarProps {
  activeModule: ModuleId;
  onModuleChange: (id: ModuleId) => void;
  isCollapsed: boolean;
  setIsCollapsed: (v: boolean) => void;
  user?: User | null;
  onLogout?: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ activeModule, onModuleChange, isCollapsed, setIsCollapsed, user, onLogout }) => {
  const [expandedMenus, setExpandedMenus] = useState<Set<ModuleId>>(new Set());

  const toggleMenu = (moduleId: ModuleId) => {
    const newExpanded = new Set(expandedMenus);
    if (newExpanded.has(moduleId)) {
      newExpanded.delete(moduleId);
    } else {
      newExpanded.add(moduleId);
    }
    setExpandedMenus(newExpanded);
  };

  const isMenuExpanded = (moduleId: ModuleId) => expandedMenus.has(moduleId);
  const isSubmenuActive = (module: any) => {
    if (!module.submenu) return false;
    return module.submenu.some((sub: any) => sub.id === activeModule);
  };

  return (
    <aside className={`${isCollapsed ? 'w-20' : 'w-72'} bg-[#1a2332] text-slate-300 min-h-screen transition-all duration-300 flex flex-col fixed left-0 top-0 bottom-0 z-50`}>
      <div className="p-6 flex items-center justify-between border-b border-[#2d3748]">
        {!isCollapsed && <span className="font-bold text-xl text-white tracking-tight">RTC <span className="text-[#d4af37]">BUFON & FRASSON</span></span>}
        <button 
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="p-2 rounded hover:bg-[#2d3748] transition-colors text-slate-400 hover:text-white"
        >
          {isCollapsed ? '➡️' : '⬅️'}
        </button>
      </div>
      
      <nav className="flex-1 overflow-y-auto py-4">
        <ul className="space-y-1 px-3">
          {MODULES.map((module) => {
            // Mostrar módulo de gerenciamento de usuários apenas para administradores
            if (module.id === ModuleId.USER_MANAGEMENT && user?.role !== 'admin') {
              return null;
            }

            // Ocultar menu de monitoramento do banco para usuários simples
            if (module.id === ModuleId.DATABASE_MONITOR && user?.role !== 'admin') {
              return null;
            }

            // Não esconder menu CADASTROS, apenas filtrar submenus depois
            
            const hasSubmenu = module.submenu && module.submenu.length > 0;
            const isExpanded = isMenuExpanded(module.id);
            const isActive = activeModule === module.id || isSubmenuActive(module);

            return (
              <li key={module.id}>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (hasSubmenu && !isCollapsed) {
                      toggleMenu(module.id);
                      // Se o menu pai for clicado e tiver submenu, não mudar o módulo ativo
                      // Apenas expandir/colapsar
                    } else if (!hasSubmenu) {
                      onModuleChange(module.id);
                    }
                  }}
                  className={`w-full flex items-start gap-4 px-4 py-3 rounded-lg transition-all duration-200 group
                    ${isActive
                      ? 'bg-[#2c5282] text-white shadow-lg shadow-[#2c5282]/30 border-l-2 border-[#d4af37]' 
                      : 'hover:bg-[#2d3748] hover:text-white text-slate-400'}`}
                >
                  <span className="text-xl shrink-0 mt-0.5">{module.icon}</span>
                  {!isCollapsed && (
                    <div className="flex-1 flex items-center justify-between">
                      <span className="text-sm font-medium leading-relaxed break-words text-left">{module.title}</span>
                      {hasSubmenu && (
                        <span className={`text-xs transition-transform ${isExpanded ? 'rotate-90' : ''}`}>
                          ▶
                        </span>
                      )}
                    </div>
                  )}
                  {isCollapsed && (
                    <div className="absolute left-full ml-2 px-2 py-1 bg-[#2d3748] text-white text-xs rounded opacity-0 group-hover:opacity-100 whitespace-normal max-w-xs pointer-events-none transition-opacity border border-[#2c5282] z-50">
                      {module.title}
                    </div>
                  )}
                </button>
                
                {/* Renderizar submenus */}
                {hasSubmenu && !isCollapsed && isExpanded && (
                  <ul className="ml-4 mt-1 space-y-1 border-l-2 border-[#2d3748] pl-2">
                    {module.submenu.map((submodule) => {
                      // Verificar se submenu de usuários deve ser mostrado apenas para admin
                      if (submodule.id === ModuleId.USERS && user?.role !== 'admin') {
                        return null;
                      }
                      
                      // Ocultar "Cadastro das Empresas" do menu PROCESSAMENTO para usuários simples
                      if (submodule.id === ModuleId.COMPANIES_PROCESS && user?.role !== 'admin') {
                        return null;
                      }
                      
                      const isSubActive = activeModule === submodule.id;
                      return (
                        <li key={submodule.id}>
                          <button
                            onClick={() => onModuleChange(submodule.id)}
                            className={`w-full flex items-start gap-3 px-3 py-2 rounded-lg transition-all duration-200 group
                              ${isSubActive
                                ? 'bg-[#2c5282]/50 text-white border-l-2 border-[#d4af37]' 
                                : 'hover:bg-[#2d3748]/50 hover:text-white text-slate-400'}`}
                          >
                            <span className="text-lg shrink-0 mt-0.5">{submodule.icon}</span>
                            <span className="text-xs font-medium leading-relaxed break-words flex-1 text-left">
                              {submodule.title}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="p-6 border-t border-[#2d3748] space-y-3">
        {user && !isCollapsed && (
          <div className="bg-[#2d3748]/50 rounded-xl p-4 border border-[#2d3748]">
            <p className="text-xs text-slate-400 mb-1 uppercase tracking-widest font-bold">Usuário</p>
            <p className="text-sm font-semibold text-white">{user.name || user.email}</p>
            <p className="text-xs text-slate-400 mt-1">{user.email}</p>
          </div>
        )}
        {!isCollapsed && (
          <div className="bg-[#2d3748]/50 rounded-xl p-4 border border-[#2d3748]">
            <p className="text-xs text-slate-400 mb-2 uppercase tracking-widest font-bold">Fase Atual</p>
            <p className="text-sm font-semibold text-[#d4af37]">Desenvolvimento Beta</p>
          </div>
        )}
        {onLogout && (
          <button
            onClick={onLogout}
            className="w-full px-4 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-400 rounded-lg text-sm font-medium transition-colors border border-red-600/30"
          >
            {isCollapsed ? '🚪' : 'Sair'}
          </button>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;
