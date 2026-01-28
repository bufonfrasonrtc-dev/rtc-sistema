#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script de Inicialização Automática
PROJETO BUFON & FRASSON - RTC
Inicia o servidor de desenvolvimento e abre o navegador automaticamente.
"""

import os
import sys
import subprocess
import time
import webbrowser
import shutil
import socket
import threading
from pathlib import Path

# Tentar importar bibliotecas para verificar banco de dados
try:
    from dotenv import load_dotenv  # type: ignore
    DOTENV_AVAILABLE = True
except ImportError:
    DOTENV_AVAILABLE = False
    load_dotenv = None  # type: ignore

try:
    import psycopg2  # type: ignore
    PSYCOPG2_AVAILABLE = True
except ImportError:
    PSYCOPG2_AVAILABLE = False
    psycopg2 = None  # type: ignore

def verificar_node_npm():
    """Verifica se Node.js e npm estão instalados e acessíveis.
    Retorna: (sucesso, versão, caminho_completo_npm)
    """
    # Estratégia 1: Tentar executar npm diretamente (mais confiável no Windows)
    try:
        result = subprocess.run(
            ["npm", "--version"],
            capture_output=True,
            text=True,
            shell=True,
            timeout=5
        )
        if result.returncode == 0 and result.stdout.strip():
            # Encontrar caminho completo do npm
            npm_path = shutil.which("npm")
            if not npm_path and sys.platform == "win32":
                # No Windows, tentar encontrar npm.cmd
                npm_path = shutil.which("npm.cmd")
                # Se ainda não encontrou, tentar usar o comando 'where'
                if not npm_path:
                    try:
                        where_result = subprocess.run(
                            ["where", "npm"],
                            capture_output=True,
                            text=True,
                            shell=True,
                            timeout=5
                        )
                        if where_result.returncode == 0 and where_result.stdout.strip():
                            npm_path = where_result.stdout.strip().split('\n')[0].strip()
                    except:
                        pass
            return True, result.stdout.strip(), npm_path
    except:
        pass
    
    # Estratégia 2: Tentar executar node diretamente
    try:
        result = subprocess.run(
            ["node", "--version"],
            capture_output=True,
            text=True,
            shell=True,
            timeout=5
        )
        if result.returncode == 0 and result.stdout.strip():
            # Node encontrado, mas vamos verificar npm novamente com caminho completo
            node_version = result.stdout.strip()
            # Tentar npm novamente após encontrar node
            try:
                npm_result = subprocess.run(
                    ["npm", "--version"],
                    capture_output=True,
                    text=True,
                    shell=True,
                    timeout=5
                )
                if npm_result.returncode == 0 and npm_result.stdout.strip():
                    npm_path = shutil.which("npm")
                    if not npm_path and sys.platform == "win32":
                        # No Windows, tentar encontrar npm.cmd
                        npm_path = shutil.which("npm.cmd")
                        # Se ainda não encontrou, tentar usar o comando 'where'
                        if not npm_path:
                            try:
                                where_result = subprocess.run(
                                    ["where", "npm"],
                                    capture_output=True,
                                    text=True,
                                    shell=True,
                                    timeout=5
                                )
                                if where_result.returncode == 0 and where_result.stdout.strip():
                                    npm_path = where_result.stdout.strip().split('\n')[0].strip()
                            except:
                                pass
                    return True, npm_result.stdout.strip(), npm_path
            except:
                pass
            # Se chegou aqui, node existe mas npm não foi encontrado
            return False, None, None
    except:
        pass
    
    # Estratégia 3: Usar shutil.which() como fallback
    npm_path = shutil.which("npm")
    if not npm_path and sys.platform == "win32":
        npm_path = shutil.which("npm.cmd")
    
    if npm_path:
        try:
            result = subprocess.run(
                [npm_path, "--version"],
                capture_output=True,
                text=True,
                shell=False,
                timeout=5
            )
            if result.returncode == 0 and result.stdout.strip():
                return True, result.stdout.strip(), npm_path
        except:
            pass
    
    # Estratégia 4: Verificar caminhos comuns do Windows
    if sys.platform == "win32":
        caminhos_comuns = [
            os.path.expanduser("~\\AppData\\Roaming\\npm\\npm.cmd"),
            "C:\\Program Files\\nodejs\\npm.cmd",
            "C:\\Program Files (x86)\\nodejs\\npm.cmd",
        ]
        for caminho in caminhos_comuns:
            if os.path.exists(caminho):
                try:
                    result = subprocess.run(
                        [caminho, "--version"],
                        capture_output=True,
                        text=True,
                        shell=False,
                        timeout=5
                    )
                    if result.returncode == 0 and result.stdout.strip():
                        return True, result.stdout.strip(), caminho
                except:
                    continue
    
    return False, None, None

def verificar_vite_global():
    """Verifica se o Vite está instalado globalmente."""
    try:
        result = subprocess.run(
            ["npm", "list", "-g", "vite"],
            capture_output=True,
            text=True,
            shell=True,
            timeout=10
        )
        # Verificar se o vite está na lista
        if result.returncode == 0 and "vite@" in result.stdout:
            # Extrair versão
            import re
            match = re.search(r'vite@([\d.]+)', result.stdout)
            if match:
                return True, match.group(1)
            return True, "instalado"
    except:
        pass
    return False, None

def instalar_vite_global():
    """Tenta instalar o Vite globalmente."""
    try:
        result = subprocess.run(
            ["npm", "install", "-g", "vite"],
            check=True,
            shell=True,
            capture_output=True,
            text=True,
            timeout=300
        )
        return True
    except:
        return False

def criar_estrutura_minima(frontend_dir):
    """Cria estrutura mínima local para vite.config.ts funcionar com Vite global."""
    try:
        node_modules = Path(frontend_dir) / "node_modules"
        vite_dir = node_modules / "vite"
        plugin_dir = node_modules / "@vitejs" / "plugin-react"
        
        # Criar diretórios
        vite_dir.mkdir(parents=True, exist_ok=True)
        plugin_dir.mkdir(parents=True, exist_ok=True)
        
        # Criar package.json para vite
        vite_pkg = vite_dir / "package.json"
        vite_pkg.write_text('''{
  "name": "vite",
  "version": "6.2.0",
  "type": "module",
  "main": "dist/node/index.js",
  "exports": {
    ".": {
      "import": "./dist/node/index.js",
      "require": "./dist/node/index.js"
    },
    "./dist/node/index.js": "./dist/node/index.js"
  }
}''', encoding='utf-8')
        
        # Criar package.json para plugin-react
        plugin_pkg = plugin_dir / "package.json"
        plugin_pkg.write_text('''{
  "name": "@vitejs/plugin-react",
  "version": "5.0.0",
  "type": "module",
  "main": "index.js",
  "exports": {
    ".": "./index.js"
  }
}''', encoding='utf-8')
        
        return True
    except Exception as e:
        return False

def instalar_pacotes_essenciais(frontend_dir):
    """Tenta instalar os pacotes essenciais via npm, se falhar cria estrutura mínima."""
    try:
        # Tentar instalar apenas os pacotes essenciais
        pacotes_essenciais = ["vite", "@vitejs/plugin-react"]
        
        for pacote in pacotes_essenciais:
            try:
                result = subprocess.run(
                    ["npm", "install", "--save-dev", pacote, "--legacy-peer-deps", "--no-audit"],
                    check=True,
                    shell=True,
                    capture_output=True,
                    text=True,
                    cwd=str(frontend_dir),
                    timeout=120
                )
            except:
                # Se falhar, tentar sem flags
                try:
                    result = subprocess.run(
                        ["npm", "install", "--save-dev", pacote],
                        check=True,
                        shell=True,
                        capture_output=True,
                        text=True,
                        cwd=str(frontend_dir),
                        timeout=120
                    )
                except:
                    # Se npm falhar completamente, criar estrutura mínima
                    return criar_estrutura_minima(frontend_dir)
        
        # Verificar se realmente instalou
        vite_ok = (Path(frontend_dir) / "node_modules" / "vite" / "package.json").exists()
        plugin_ok = (Path(frontend_dir) / "node_modules" / "@vitejs" / "plugin-react" / "package.json").exists()
        
        if not vite_ok or not plugin_ok:
            return criar_estrutura_minima(frontend_dir)
        
        return True
    except:
        # Se tudo falhar, criar estrutura mínima
        return criar_estrutura_minima(frontend_dir)

def verificar_porta_disponivel(host, port, timeout=1):
    """Verifica se uma porta está respondendo."""
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.settimeout(timeout)
        result = sock.connect_ex((host, port))
        sock.close()
        return result == 0
    except:
        return False

def ler_output(pipe, prefix=""):
    """Lê output de um pipe linha por linha."""
    try:
        for line in iter(pipe.readline, ''):
            if line:
                print(f"{prefix}{line}", end='')
    except:
        pass


def verificar_conexao_banco(script_dir):
    """Verifica se o banco de dados está configurado e conectado."""
    GREEN = '\033[92m'
    YELLOW = '\033[93m'
    BLUE = '\033[94m'
    RED = '\033[91m'
    RESET = '\033[0m'
    
    env_path = script_dir / "backend" / ".env"
    
    # Verificar se .env existe
    if not env_path.exists():
        return {
            'configurado': False,
            'conectado': False,
            'mensagem': f'Arquivo .env não encontrado em: {env_path}',
            'detalhes': 'Configure o arquivo backend/.env com as credenciais do banco de dados'
        }
    
    # Verificar se as bibliotecas necessárias estão instaladas
    if not DOTENV_AVAILABLE:
        return {
            'configurado': False,
            'conectado': False,
            'mensagem': 'python-dotenv não está instalado',
            'detalhes': 'Execute: pip install python-dotenv'
        }
    
    if not PSYCOPG2_AVAILABLE:
        return {
            'configurado': False,
            'conectado': False,
            'mensagem': 'psycopg2 não está instalado',
            'detalhes': 'Execute: pip install psycopg2-binary'
        }
    
    # Carregar configurações
    try:
        if not load_dotenv:
            return {
                'configurado': False,
                'conectado': False,
                'mensagem': 'python-dotenv não está instalado',
                'detalhes': 'Execute: pip install python-dotenv'
            }
        load_dotenv(env_path)
        
        # Verificar variáveis
        database_url = os.getenv('DATABASE_URL')
        db_host = os.getenv('DB_HOST')
        db_user = os.getenv('DB_USER')
        db_password = os.getenv('DB_PASSWORD')
        db_name = os.getenv('DB_NAME', 'postgres')
        db_port = os.getenv('DB_PORT', '5432')
        
        # Verificar se está configurado
        if not database_url and not all([db_host, db_user, db_password]):
            return {
                'configurado': False,
                'conectado': False,
                'mensagem': 'Configurações incompletas no .env',
                'detalhes': 'Configure DB_HOST, DB_USER, DB_PASSWORD ou DATABASE_URL',
                'host': 'N/A',
                'database': 'N/A'
            }
        
        # Tentar conectar
        try:
            if not psycopg2:
                return {
                    'configurado': False,
                    'conectado': False,
                    'mensagem': 'psycopg2 não está instalado',
                    'detalhes': 'Execute: pip install psycopg2-binary'
                }
            
            if database_url:
                conn = psycopg2.connect(
                    database_url,
                    connect_timeout=5
                )
                host_info = 'DATABASE_URL configurado'
            else:
                conn = psycopg2.connect(
                    host=db_host,
                    port=int(db_port),
                    database=db_name,
                    user=db_user,
                    password=db_password,
                    connect_timeout=5
                )
                host_info = db_host
            
            # Testar conexão
            cur = conn.cursor()
            cur.execute('SELECT version()')
            result = cur.fetchone()
            version = result[0] if result else 'N/A'
            cur.close()
            conn.close()
            
            return {
                'configurado': True,
                'conectado': True,
                'mensagem': 'Conectado com sucesso!',
                'host': host_info,
                'database': db_name,
                'port': db_port,
                'version': version.split(',')[0] if isinstance(version, str) else 'N/A'
            }
        except Exception as e:
            # Erro ao conectar
            return {
                'configurado': True,
                'conectado': False,
                'mensagem': 'Erro ao conectar ao banco de dados',
                'detalhes': str(e),
                'host': db_host if db_host else 'N/A',
                'database': db_name,
                'port': db_port
            }
    except Exception as e:
        return {
            'configurado': False,
            'conectado': False,
            'mensagem': 'Erro ao carregar configurações',
            'detalhes': str(e)
        }

def main():
    # Cores para output no terminal
    GREEN = '\033[92m'
    YELLOW = '\033[93m'
    BLUE = '\033[94m'
    RED = '\033[91m'
    RESET = '\033[0m'
    
    print(f"{BLUE}{'='*60}{RESET}")
    print(f"{BLUE}  PROJETO BUFON & FRASSON - RTC{RESET}")
    print(f"{BLUE}  Iniciando Aplicação...{RESET}")
    print(f"{BLUE}{'='*60}{RESET}\n")
    
    # Verificar Node.js e npm ANTES de tudo
    print(f"{YELLOW}[0/4]{RESET} Verificando Node.js e npm...")
    npm_ok, npm_version, npm_path = verificar_node_npm()
    
    if not npm_ok:
        print(f"    {RED}✗ Node.js/npm não encontrado!{RESET}\n")
        print(f"{RED}{'='*60}{RESET}")
        print(f"{RED}  ERRO: Node.js não está instalado ou não está no PATH{RESET}")
        print(f"{RED}{'='*60}{RESET}\n")
        
        # Diagnóstico adicional
        print(f"{YELLOW}DIAGNÓSTICO:{RESET}")
        print(f"    Verificando possíveis causas...\n")
        
        # Verificar se node está em algum lugar
        node_encontrado = False
        try:
            result = subprocess.run(
                ["where", "node"] if sys.platform == "win32" else ["which", "node"],
                capture_output=True,
                text=True,
                shell=True,
                timeout=5
            )
            if result.returncode == 0 and result.stdout.strip():
                print(f"    {YELLOW}⚠ Node.js encontrado em: {result.stdout.strip()}{RESET}")
                print(f"    {YELLOW}⚠ Mas não está acessível no PATH atual do PowerShell{RESET}\n")
                node_encontrado = True
        except:
            pass
        
        if not node_encontrado:
            # Verificar caminhos comuns
            caminhos_verificar = []
            if sys.platform == "win32":
                caminhos_verificar = [
                    os.path.expanduser("~\\AppData\\Roaming\\npm"),
                    "C:\\Program Files\\nodejs",
                    "C:\\Program Files (x86)\\nodejs",
                ]
            
            encontrado_em = []
            for caminho in caminhos_verificar:
                if os.path.exists(caminho):
                    encontrado_em.append(caminho)
            
            if encontrado_em:
                print(f"    {YELLOW}⚠ Node.js pode estar instalado em:{RESET}")
                for caminho in encontrado_em:
                    print(f"      • {caminho}")
                print(f"    {YELLOW}⚠ Mas não está no PATH do PowerShell{RESET}\n")
        
        print(f"{YELLOW}SOLUÇÕES:{RESET}\n")
        print(f"    {BLUE}OPÇÃO 1 - Instalar/Reinstalar Node.js (RECOMENDADO):{RESET}")
        print(f"    1. Baixe e instale o Node.js de: {BLUE}https://nodejs.org/{RESET}")
        print(f"    2. Durante a instalação, certifique-se de marcar:")
        print(f"       ✓ 'Add to PATH'")
        print(f"       ✓ 'Automatically install the necessary tools'")
        print(f"    3. {RED}IMPORTANTE: Feche TODOS os terminais/PowerShell abertos{RESET}")
        print(f"    4. Abra um NOVO PowerShell e execute este script novamente\n")
        
        if sys.platform == "win32":
            print(f"    {BLUE}OPÇÃO 2 - Adicionar Node.js ao PATH manualmente:{RESET}")
            print(f"    1. Encontre onde o Node.js está instalado (geralmente:")
            print(f"       C:\\Program Files\\nodejs ou")
            print(f"       %USERPROFILE%\\AppData\\Roaming\\npm)")
            print(f"    2. Adicione ao PATH do sistema:")
            print(f"       • Pressione Win+R, digite: {BLUE}sysdm.cpl{RESET}")
            print(f"       • Aba 'Avançado' → 'Variáveis de Ambiente'")
            print(f"       • Em 'Variáveis do sistema', edite 'Path'")
            print(f"       • Adicione o caminho do Node.js")
            print(f"    3. Feche TODOS os terminais e abra um novo\n")
        
        print(f"    {BLUE}OPÇÃO 3 - Verificar instalação atual:{RESET}")
        print(f"    Execute no PowerShell (como Administrador):")
        print(f"    {BLUE}where.exe node{RESET}")
        print(f"    {BLUE}where.exe npm{RESET}")
        print(f"    {BLUE}$env:PATH -split ';' | Select-String -Pattern 'node'{RESET}\n")
        
        print(f"    {BLUE}OPÇÃO 4 - Atualizar PATH na sessão atual (temporário):{RESET}")
        print(f"    Execute no PowerShell ANTES de rodar este script:")
        if sys.platform == "win32":
            print(f"    {BLUE}$env:PATH += ';C:\\Program Files\\nodejs'{RESET}")
            print(f"    {BLUE}$env:PATH += ';$env:APPDATA\\npm'{RESET}\n")
        
        print(f"{YELLOW}Para verificar se está funcionando após a instalação:{RESET}")
        print(f"    {BLUE}node --version{RESET}")
        print(f"    {BLUE}npm --version{RESET}\n")
        
        input("Pressione ENTER para sair...")
        sys.exit(1)
    
    print(f"    {GREEN}✓ npm encontrado (versão {npm_version}){RESET}\n")
    
    # Obter o diretório do script
    script_dir = Path(__file__).parent.absolute()
    os.chdir(script_dir)
    
    # Definir diretório do frontend
    frontend_dir = script_dir / "frontend"
    
    print(f"{YELLOW}[1/4]{RESET} Verificando diretório...")
    print(f"    Diretório raiz: {script_dir}")
    print(f"    Diretório frontend: {frontend_dir}\n")
    
    # Verificar se frontend existe
    if not frontend_dir.exists():
        print(f"{RED}ERRO: Diretório frontend não encontrado!{RESET}")
        print(f"    Esperado em: {frontend_dir}")
        sys.exit(1)
    
    # Verificar se package.json existe no frontend
    if not (frontend_dir / "package.json").exists():
        print(f"{RED}ERRO: package.json não encontrado no diretório frontend!{RESET}")
        print(f"    Esperado em: {frontend_dir / 'package.json'}")
        print(f"    Certifique-se de que o frontend está configurado corretamente.")
        sys.exit(1)
    
    # Verificar se node_modules existe
    print(f"{YELLOW}[2/5]{RESET} Verificando dependências do frontend...")
    node_modules = frontend_dir / "node_modules"
    vite_bin = node_modules / ".bin" / "vite.cmd"
    vite_bin_unix = node_modules / ".bin" / "vite"
    
    # Verificar se Vite está instalado globalmente
    vite_global_ok, vite_global_version = verificar_vite_global()
    usar_vite_global = False
    
    if not node_modules.exists() or (not vite_bin.exists() and not vite_bin_unix.exists()):
        if not node_modules.exists():
            print(f"    {YELLOW}Dependências não encontradas. Instalando...{RESET}")
        else:
            print(f"    {YELLOW}Vite não encontrado. Limpando e reinstalando dependências...{RESET}")
            # Limpar cache e node_modules se houver problemas
            print(f"    {BLUE}Limpando cache do npm...{RESET}")
            try:
                subprocess.run(
                    ["npm", "cache", "clean", "--force"],
                    shell=True,
                    capture_output=True,
                    cwd=str(frontend_dir),
                    timeout=30
                )
            except:
                pass
            
            # Remover node_modules se existir mas estiver corrompido
            if node_modules.exists():
                print(f"    {BLUE}Removendo node_modules corrompido...{RESET}")
                try:
                    shutil.rmtree(node_modules, ignore_errors=True)
                except:
                    pass
            
            # Remover package-lock.json se existir
            package_lock = frontend_dir / "package-lock.json"
            if package_lock.exists():
                try:
                    package_lock.unlink()
                except:
                    pass
        
        try:
            print(f"    {BLUE}Instalando dependências (isso pode levar alguns minutos)...{RESET}")
            result = subprocess.run(
                ["npm", "install"],
                check=True,
                shell=True,
                capture_output=True,
                text=True,
                cwd=str(frontend_dir),
                timeout=300  # 5 minutos máximo
            )
            
            # Verificar se há erros críticos mesmo com código de retorno 0
            output_completo = (result.stdout or "") + (result.stderr or "")
            tar_errors = ["TAR_ENTRY_ERROR", "EBADF", "bad file descriptor"]
            if any(err in output_completo for err in tar_errors):
                # Erro detectado mesmo com sucesso aparente
                raise subprocess.CalledProcessError(1, "npm install", output_completo, "")
            
            # Verificar se o vite foi realmente instalado
            if not vite_bin.exists() and not vite_bin_unix.exists():
                raise subprocess.CalledProcessError(1, "npm install", output_completo, "Vite não foi instalado corretamente")
            
            print(f"    {GREEN}✓ Dependências instaladas com sucesso!{RESET}\n")
        except subprocess.TimeoutExpired:
            print(f"    {RED}ERRO: Instalação demorou muito tempo.{RESET}")
            print(f"    Tente executar manualmente: npm install")
            input("\nPressione ENTER para sair...")
            sys.exit(1)
        except subprocess.CalledProcessError as e:
            error_output = (e.stderr or "") + (e.stdout or "")
            
            # Detectar vários tipos de erros relacionados a TAR/cache/permissões
            tar_errors = [
                "TAR_ENTRY_ERROR", "TAR_BAD_ARCHIVE", "EBADF", 
                "bad file descriptor", "unknown error, write",
                "ENOENT", "EACCES", "EPERM"
            ]
            is_tar_error = any(err in error_output for err in tar_errors)
            is_cache_error = "cache" in error_output.lower() or "corrupted" in error_output.lower()
            
            if is_tar_error or is_cache_error:
                print(f"    {YELLOW}Detectado: Erro de instalação (TAR/Cache/Permissões).{RESET}")
                print(f"    {BLUE}Tentando estratégias de recuperação...{RESET}\n")
                
                # Estratégia 1: Limpar cache e tentar novamente
                print(f"    {BLUE}[Estratégia 1/3] Limpando cache do npm...{RESET}")
                try:
                    subprocess.run(
                        ["npm", "cache", "clean", "--force"],
                        shell=True,
                        capture_output=True,
                        cwd=str(frontend_dir),
                        timeout=30
                    )
                    time.sleep(2)  # Aguardar cache limpar completamente
                except:
                    pass
                
                # Estratégia 2: Remover node_modules e package-lock.json com mais cuidado
                print(f"    {BLUE}[Estratégia 2/3] Removendo arquivos corrompidos...{RESET}")
                
                # Tentar fechar processos que possam estar usando os arquivos (Windows)
                if sys.platform == "win32":
                    try:
                        # Tentar usar taskkill para fechar processos Node.js
                        subprocess.run(
                            ["taskkill", "/F", "/IM", "node.exe", "/T"],
                            shell=True,
                            capture_output=True,
                            timeout=5
                        )
                        time.sleep(1)
                    except:
                        pass
                
                # Remover node_modules com múltiplas tentativas
                if node_modules.exists():
                    max_tentativas_rm = 3
                    for tentativa_rm in range(max_tentativas_rm):
                        try:
                            shutil.rmtree(node_modules, ignore_errors=True)
                            time.sleep(1)
                            if not node_modules.exists():
                                break
                        except:
                            if tentativa_rm < max_tentativas_rm - 1:
                                time.sleep(2)
                            pass
                
                # Remover package-lock.json
                package_lock = frontend_dir / "package-lock.json"
                if package_lock.exists():
                    try:
                        package_lock.unlink()
                    except:
                        pass
                
                # Estratégia 3: Tentar instalar com flags diferentes
                print(f"    {BLUE}[Estratégia 3/3] Reinstalando com configurações otimizadas...{RESET}")
                
                # Tentar com --legacy-peer-deps e --no-audit para reduzir problemas
                estrategias_install = [
                    (["npm", "install", "--legacy-peer-deps", "--no-audit"], "com flags de compatibilidade"),
                    (["npm", "install", "--no-optional"], "sem dependências opcionais"),
                    (["npm", "install"], "padrão")
                ]
                
                instalado = False
                for cmd, descricao in estrategias_install:
                    try:
                        print(f"    {BLUE}Tentando instalar {descricao}...{RESET}")
                        result = subprocess.run(
                            cmd,
                            check=True,
                            shell=True,
                            capture_output=True,
                            text=True,
                            cwd=str(frontend_dir),
                            timeout=300
                        )
                        print(f"    {GREEN}✓ Dependências instaladas com sucesso!{RESET}\n")
                        instalado = True
                        break
                    except subprocess.TimeoutExpired:
                        print(f"    {YELLOW}Timeout na instalação. Tentando próxima estratégia...{RESET}")
                        continue
                    except subprocess.CalledProcessError:
                        continue
                
                if not instalado:
                    # Tentar usar Vite global como última opção
                    if vite_global_ok:
                        print(f"    {YELLOW}Instalação local falhou, mas Vite global encontrado!{RESET}")
                        print(f"    {YELLOW}Criando estrutura mínima local para o vite.config.ts...{RESET}")
                        if criar_estrutura_minima(frontend_dir):
                            print(f"    {GREEN}✓ Estrutura mínima criada!{RESET}")
                            print(f"    {GREEN}Usando Vite global (versão {vite_global_version})...{RESET}\n")
                            usar_vite_global = True
                        else:
                            print(f"    {YELLOW}Aviso: Não foi possível criar estrutura mínima.{RESET}")
                            print(f"    {YELLOW}Mas vamos tentar usar o Vite global mesmo assim...{RESET}\n")
                            usar_vite_global = True
                    else:
                        print(f"    {YELLOW}Tentando instalar Vite globalmente como alternativa...{RESET}")
                        if instalar_vite_global():
                            print(f"    {GREEN}✓ Vite instalado globalmente com sucesso!{RESET}")
                            print(f"    {YELLOW}Criando estrutura mínima local...{RESET}")
                            if criar_estrutura_minima(frontend_dir):
                                print(f"    {GREEN}✓ Estrutura mínima criada!{RESET}\n")
                                usar_vite_global = True
                            else:
                                print(f"    {YELLOW}Aviso: Não foi possível criar estrutura mínima.{RESET}")
                                print(f"    {YELLOW}Mas vamos tentar usar o Vite global mesmo assim...{RESET}\n")
                                usar_vite_global = True
                        else:
                            print(f"    {RED}ERRO: Todas as estratégias automáticas falharam.{RESET}")
                            print(f"\n    {YELLOW}SOLUÇÕES MANUAIS:{RESET}\n")
                            print(f"    {BLUE}OPÇÃO 1 - Instalar Vite globalmente (RECOMENDADO):{RESET}")
                            print(f"    Execute no PowerShell (como Admin):{RESET}")
                            print(f"    {BLUE}npm install -g vite{RESET}\n")
                            print(f"    {BLUE}OPÇÃO 2 - Executar script batch:{RESET}")
                            print(f"    Execute como Administrador: {BLUE}Limpar_Instalar.bat{RESET}\n")
                            print(f"    {BLUE}OPÇÃO 3 - Executar manualmente no PowerShell (como Admin):{RESET}")
                            print(f"    {BLUE}cd \"{frontend_dir}\"{RESET}")
                            print(f"    {BLUE}npm cache clean --force{RESET}")
                            print(f"    {BLUE}Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue{RESET}")
                            print(f"    {BLUE}Remove-Item -Force package-lock.json -ErrorAction SilentlyContinue{RESET}")
                            print(f"    {BLUE}npm install --legacy-peer-deps{RESET}\n")
                            print(f"    {BLUE}OPÇÃO 4 - Verificar problemas comuns:{RESET}")
                            print(f"    • Feche todos os editores de código e terminais")
                            print(f"    • Desative temporariamente o antivírus")
                            print(f"    • Execute o PowerShell como Administrador")
                            print(f"    • Verifique se há espaço em disco suficiente")
                            print(f"    • Tente mover o projeto para um caminho sem espaços/caracteres especiais\n")
                            input("Pressione ENTER para sair...")
                            sys.exit(1)
            else:
                print(f"    {RED}ERRO: Falha ao instalar dependências.{RESET}")
                if e.stderr:
                    error_msg = e.stderr[:500] if len(e.stderr) > 500 else e.stderr
                    print(f"    {RED}Detalhes: {error_msg}{RESET}")
                if e.stdout:
                    output_msg = e.stdout[:500] if len(e.stdout) > 500 else e.stdout
                    print(f"    {YELLOW}Output: {output_msg}{RESET}")
                input("\nPressione ENTER para sair...")
                sys.exit(1)
        except FileNotFoundError:
            print(f"    {RED}ERRO: npm não encontrado!{RESET}")
            print(f"    Isso não deveria acontecer. Verifique a instalação do Node.js.")
            input("\nPressione ENTER para sair...")
            sys.exit(1)
    else:
        print(f"    {GREEN}✓ Dependências já instaladas.{RESET}\n")
    
    # Verificar novamente se Vite global está disponível e configurar se necessário
    if usar_vite_global or (not vite_bin.exists() and not vite_bin_unix.exists()):
        vite_global_ok, vite_global_version = verificar_vite_global()
        if vite_global_ok:
            # Verificar se os pacotes essenciais estão instalados (vite e @vitejs/plugin-react)
            vite_local_ok = (node_modules / "vite" / "package.json").exists() if node_modules.exists() else False
            plugin_react_ok = (node_modules / "@vitejs" / "plugin-react" / "package.json").exists() if node_modules.exists() else False
            
            if not vite_local_ok or not plugin_react_ok:
                print(f"    {YELLOW}Pacotes essenciais não encontrados. Criando estrutura mínima...{RESET}")
                if criar_estrutura_minima(frontend_dir):
                    print(f"    {GREEN}✓ Estrutura mínima criada!{RESET}\n")
                else:
                    print(f"    {YELLOW}Aviso: Não foi possível criar estrutura mínima.{RESET}")
                    print(f"    {YELLOW}Tentando continuar mesmo assim...{RESET}\n")
            
            # Verificar se as dependências principais estão instaladas (React, etc.)
            react_installed = (node_modules / "react").exists() if node_modules.exists() else False
            
            if react_installed:
                usar_vite_global = True
                print(f"    {GREEN}✓ Usando Vite global (versão {vite_global_version}){RESET}\n")
            elif node_modules.exists():
                # node_modules existe mas React não está instalado - tentar instalar apenas React
                print(f"    {YELLOW}React não encontrado. Tentando instalar dependências principais...{RESET}")
                try:
                    result = subprocess.run(
                        ["npm", "install", "react", "react-dom", "--legacy-peer-deps", "--no-audit"],
                        check=True,
                        shell=True,
                        capture_output=True,
                        text=True,
                        cwd=str(frontend_dir),
                        timeout=180
                    )
                    if (node_modules / "react").exists():
                        print(f"    {GREEN}✓ React instalado!{RESET}\n")
                        usar_vite_global = True
                    else:
                        print(f"    {YELLOW}Aviso: React pode não estar completamente instalado.{RESET}")
                        print(f"    {YELLOW}Mas vamos tentar continuar...{RESET}\n")
                        usar_vite_global = True
                except:
                    print(f"    {YELLOW}Aviso: Não foi possível instalar React via npm.{RESET}")
                    print(f"    {YELLOW}Mas vamos tentar usar o Vite global mesmo assim...{RESET}\n")
                    usar_vite_global = True
            else:
                # Não há node_modules - criar estrutura mínima e tentar instalar React
                print(f"    {YELLOW}node_modules não encontrado. Criando estrutura e instalando React...{RESET}")
                criar_estrutura_minima(frontend_dir)
                try:
                    result = subprocess.run(
                        ["npm", "install", "react", "react-dom", "--legacy-peer-deps", "--no-audit"],
                        check=True,
                        shell=True,
                        capture_output=True,
                        text=True,
                        cwd=str(frontend_dir),
                        timeout=180
                    )
                    usar_vite_global = True
                    print(f"    {GREEN}✓ Estrutura criada e React instalado!{RESET}\n")
                except:
                    print(f"    {YELLOW}Aviso: Não foi possível instalar React, mas estrutura mínima criada.{RESET}")
                    print(f"    {YELLOW}Vamos tentar usar o Vite global mesmo assim...{RESET}\n")
                    usar_vite_global = True
    
    # Verificar conexão com banco de dados
    print(f"{YELLOW}[3/6]{RESET} Verificando conexão com banco de dados...")
    db_status = verificar_conexao_banco(script_dir)
    
    if db_status['configurado']:
        if db_status['conectado']:
            print(f"    {GREEN}✓ Banco de dados conectado!{RESET}")
            print(f"    {BLUE}Host: {db_status.get('host', 'N/A')}{RESET}")
            print(f"    {BLUE}Database: {db_status.get('database', 'N/A')}{RESET}")
            if 'version' in db_status:
                print(f"    {BLUE}Versão: {db_status['version']}{RESET}")
        else:
            print(f"    {YELLOW}⚠ Banco configurado mas não conectado{RESET}")
            print(f"    {YELLOW}Detalhes: {db_status.get('detalhes', db_status.get('mensagem', 'Erro desconhecido'))}{RESET}")
            print(f"    {BLUE}Host: {db_status.get('host', 'N/A')}{RESET}")
            print(f"    {BLUE}Database: {db_status.get('database', 'N/A')}{RESET}")
            print(f"    {YELLOW}O sistema funcionará em modo local (memória){RESET}")
    else:
        print(f"    {YELLOW}⚠ Banco de dados não configurado{RESET}")
        print(f"    {YELLOW}Mensagem: {db_status.get('mensagem', 'Arquivo .env não encontrado')}{RESET}")
        if 'detalhes' in db_status:
            print(f"    {BLUE}Detalhes: {db_status['detalhes']}{RESET}")
        print(f"    {YELLOW}O sistema funcionará em modo local (memória){RESET}")
        print(f"    {BLUE}Para configurar, edite: backend/.env{RESET}\n")
        print(f"    {BLUE}Exemplo de configuração no .env:{RESET}")
        print(f"    {BLUE}DB_HOST=seu-host.rds.amazonaws.com{RESET}")
        print(f"    {BLUE}DB_PORT=5432{RESET}")
        print(f"    {BLUE}DB_NAME=postgres{RESET}")
        print(f"    {BLUE}DB_USER=seu_usuario{RESET}")
        print(f"    {BLUE}DB_PASSWORD=sua_senha{RESET}")
        print(f"    {BLUE}# OU use DATABASE_URL:{RESET}")
        print(f"    {BLUE}# DATABASE_URL=postgresql://usuario:senha@host:5432/database{RESET}")
    
    print()  # Linha em branco
    
    # Verificar e iniciar backend
    print(f"{YELLOW}[4/7]{RESET} Verificando backend...")
    backend_dir = script_dir / "backend"
    backend_package_json = backend_dir / "package.json"
    backend_node_modules = backend_dir / "node_modules"
    
    backend_process = None
    if backend_package_json.exists():
        print(f"    {BLUE}Backend encontrado. Verificando dependências...{RESET}")
        
        # Verificar se node_modules existe no backend
        if not backend_node_modules.exists():
            print(f"    {YELLOW}Instalando dependências do backend...{RESET}")
            try:
                # Criar ambiente com PATH atualizado para garantir que npm seja encontrado
                env = os.environ.copy()
                if npm_path:
                    # Adicionar diretório do npm ao PATH
                    npm_dir = os.path.dirname(npm_path)
                    env['PATH'] = npm_dir + os.pathsep + env.get('PATH', '')
                
                # No Windows, sempre usar shell=True para garantir que .cmd seja executado corretamente
                subprocess.run(
                    ["npm", "install"],
                    check=True,
                    shell=True,
                    capture_output=True,
                    text=True,
                    cwd=str(backend_dir),
                    env=env,
                    timeout=300
                )
                print(f"    {GREEN}✓ Dependências do backend instaladas!{RESET}\n")
            except:
                print(f"    {YELLOW}⚠ Não foi possível instalar dependências do backend.{RESET}")
                print(f"    {YELLOW}O backend pode não funcionar corretamente.{RESET}\n")
        
        # Iniciar backend
        print(f"    {BLUE}Iniciando servidor backend na porta 3001...{RESET}")
        try:
            # Criar ambiente com PATH atualizado para garantir que npm seja encontrado
            env = os.environ.copy()
            if npm_path:
                # Adicionar diretório do npm ao PATH
                npm_dir = os.path.dirname(npm_path)
                env['PATH'] = npm_dir + os.pathsep + env.get('PATH', '')
            
            # No Windows, sempre usar shell=True para garantir que .cmd seja executado corretamente
            backend_process = subprocess.Popen(
                ["npm", "start"],
                shell=True,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
                universal_newlines=True,
                cwd=str(backend_dir),
                env=env
            )
            
            # Aguardar e verificar se o backend realmente iniciou
            print(f"    {BLUE}Aguardando backend iniciar...{RESET}")
            max_tentativas_backend = 20  # 20 segundos máximo
            tentativa_backend = 0
            backend_ok = False
            
            # Ler logs em tempo real enquanto aguarda
            while tentativa_backend < max_tentativas_backend:
                time.sleep(0.5)
                tentativa_backend += 0.5
                
                # Verificar se o processo ainda está rodando
                if backend_process.poll() is not None:
                    # Processo terminou, ler output para ver erro
                    print(f"\n    {RED}ERRO: Backend terminou antes de iniciar!{RESET}")
                    try:
                        if backend_process.stdout is not None:
                            output = backend_process.stdout.read()
                            if output:
                                print(f"    {YELLOW}Logs do backend:{RESET}")
                                # Mostrar últimas linhas do log
                                lines = output.split('\n')
                                for line in lines[-10:]:
                                    if line.strip():
                                        print(f"    {line}")
                    except:
                        pass
                    print(f"\n    {RED}O backend não pode ser iniciado. Verifique os erros acima.{RESET}")
                    print(f"    {YELLOW}Tente iniciar manualmente: cd backend && npm start{RESET}")
                    print(f"\n    {RED}Não é possível continuar sem o backend.{RESET}")
                    print(f"    {YELLOW}Corrija os erros e execute o script novamente.{RESET}\n")
                    input("Pressione ENTER para sair...")
                    sys.exit(1)
                
                # Tentar ler logs do backend (sem bloquear)
                # Nota: No Windows, a leitura pode ser limitada, mas vamos tentar
                try:
                    # Não vamos tentar ler aqui para não bloquear
                    # A verificação HTTP é mais confiável
                    pass
                except:
                    pass
                
                # Verificar se a porta 3001 está respondendo E fazer verificação HTTP
                if verificar_porta_disponivel('localhost', 3001):
                    # Tentar fazer uma requisição HTTP real
                    try:
                        import urllib.request
                        req = urllib.request.Request('http://localhost:3001/api/health', method='GET')
                        req.add_header('User-Agent', 'Iniciar_App.py')
                        with urllib.request.urlopen(req, timeout=2) as response:
                            if response.status == 200:
                                backend_ok = True
                                print(f"    {GREEN}✓ Backend iniciado e respondendo corretamente na porta 3001!{RESET}\n")
                                break
                    except:
                        # Porta está aberta mas não responde HTTP ainda, continuar aguardando
                        pass
                
                if int(tentativa_backend) % 3 == 0 and tentativa_backend > 0:
                    print(f"    {YELLOW}Aguardando... ({int(tentativa_backend)}s){RESET}")
            
            if not backend_ok:
                print(f"\n    {RED}ERRO: Backend não respondeu após {max_tentativas_backend} segundos.{RESET}")
                print(f"    {YELLOW}Verificando logs do backend...{RESET}")
                
                # Tentar ler logs restantes
                try:
                    if backend_process.stdout:
                        remaining = backend_process.stdout.read()
                        if remaining:
                            print(f"    {YELLOW}Últimos logs:{RESET}")
                            lines = remaining.split('\n')
                            for line in lines[-15:]:
                                if line.strip():
                                    print(f"    {line}")
                except:
                    pass
                
                # Verificar se o processo ainda está rodando
                if backend_process.poll() is None:
                    print(f"\n    {YELLOW}O processo do backend ainda está rodando, mas não está respondendo.{RESET}")
                    print(f"    {YELLOW}Possíveis causas:{RESET}")
                    print(f"      • Erro no código do backend")
                    print(f"      • Porta 3001 ocupada por outro processo")
                    print(f"      • Problema com dependências")
                    print(f"\n    {BLUE}Tente iniciar manualmente para ver os erros:{RESET}")
                    print(f"    {BLUE}cd backend{RESET}")
                    print(f"    {BLUE}npm start{RESET}\n")
                else:
                    print(f"\n    {RED}O processo do backend terminou.{RESET}")
                    print(f"    {YELLOW}Verifique os logs acima para identificar o problema.{RESET}\n")
                
                print(f"    {RED}Não é possível continuar sem o backend funcionando.{RESET}")
                print(f"    {YELLOW}Corrija os erros e execute o script novamente.{RESET}\n")
                if backend_process:
                    backend_process.terminate()
                input("Pressione ENTER para sair...")
                sys.exit(1)
                
        except Exception as e:
            print(f"    {RED}ERRO: Não foi possível iniciar o backend: {e}{RESET}")
            print(f"    {YELLOW}Detalhes do erro:{RESET}")
            import traceback
            print(f"    {traceback.format_exc()}")
            print(f"\n    {RED}Não é possível continuar sem o backend.{RESET}")
            print(f"    {YELLOW}Corrija os erros e execute o script novamente.{RESET}\n")
            input("Pressione ENTER para sair...")
            sys.exit(1)
    else:
        print(f"    {YELLOW}Backend não encontrado. Continuando apenas com frontend...{RESET}\n")
    
    # Iniciar o servidor de desenvolvimento
    print(f"{YELLOW}[5/7]{RESET} Iniciando servidor de desenvolvimento...")
    
    try:
        # Iniciar o servidor em um processo separado
        if usar_vite_global:
            print(f"    {BLUE}Executando: vite (global){RESET}\n")
            print(f"    {BLUE}Iniciando processo vite...{RESET}")
            # Usar vite diretamente (global)
            process = subprocess.Popen(
                ["vite"],
                shell=True,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
                universal_newlines=True,
                cwd=str(frontend_dir)
            )
        else:
            # Priorizar node com vite.js diretamente (mais confiável para caminhos com caracteres especiais)
            vite_js_path = node_modules / "vite" / "bin" / "vite.js"
            vite_bin_unix_path = node_modules / ".bin" / "vite"
            vite_bin_path = node_modules / ".bin" / "vite.cmd"
            
            if vite_js_path.exists():
                # Usar node diretamente com vite.js (evita problemas com npx, .cmd e caminhos)
                print(f"    {BLUE}Executando: vite (local via node){RESET}\n")
                print(f"    {BLUE}Iniciando processo vite...{RESET}")
                node_exe = shutil.which("node")
                if not node_exe:
                    raise FileNotFoundError("node não encontrado no PATH")
                # Usar caminho absoluto e normalizado para evitar problemas com caracteres especiais
                vite_js_abs = str(vite_js_path.resolve())
                process = subprocess.Popen(
                    [node_exe, vite_js_abs],
                    shell=False,  # Não usar shell para evitar problemas com caracteres especiais
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    bufsize=1,
                    universal_newlines=True,
                    cwd=str(frontend_dir.resolve())
                )
            elif vite_bin_unix_path.exists():
                # Unix/Linux: usar vite diretamente
                print(f"    {BLUE}Executando: vite (local via bin){RESET}\n")
                print(f"    {BLUE}Iniciando processo vite...{RESET}")
                process = subprocess.Popen(
                    [str(vite_bin_unix_path)],
                    shell=False,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    bufsize=1,
                    universal_newlines=True,
                    cwd=str(frontend_dir)
                )
            elif vite_bin_path.exists():
                # Windows: usar vite.cmd diretamente (última opção, pois pode ter problemas com caminhos)
                print(f"    {BLUE}Executando: vite (local via .cmd){RESET}\n")
                print(f"    {BLUE}Iniciando processo vite...{RESET}")
                process = subprocess.Popen(
                    [str(vite_bin_path)],
                    shell=False,  # Não usar shell para evitar problemas com caracteres especiais
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    bufsize=1,
                    universal_newlines=True,
                    cwd=str(frontend_dir)
                )
            else:
                # Fallback: usar npm run dev (agora usa node diretamente, sem npx)
                print(f"    {BLUE}Executando: npm run dev{RESET}\n")
                print(f"    {BLUE}Iniciando processo npm...{RESET}")
                # Criar ambiente com PATH atualizado
                env = os.environ.copy()
                node_modules_bin = frontend_dir / 'node_modules' / '.bin'
                if node_modules_bin.exists():
                    env['PATH'] = str(node_modules_bin) + os.pathsep + env.get('PATH', '')
                
                # Adicionar diretório do npm ao PATH se tiver caminho completo
                if npm_path:
                    npm_dir = os.path.dirname(npm_path)
                    env['PATH'] = npm_dir + os.pathsep + env.get('PATH', '')
                
                # No Windows, sempre usar shell=True para garantir que .cmd seja executado corretamente
                process = subprocess.Popen(
                    ["npm", "run", "dev"],
                    shell=True,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    bufsize=1,
                    universal_newlines=True,
                    cwd=str(frontend_dir),
                    env=env
                )
        
        # Aguardar o servidor iniciar (verificar se a porta está respondendo)
        print(f"{YELLOW}[6/7]{RESET} Aguardando servidor iniciar...")
        print(f"    {BLUE}Aguardando resposta na porta 3000...{RESET}")
        
        # URL da aplicação
        url = "http://localhost:3000"
        max_tentativas = 30  # 30 segundos máximo
        tentativa = 0
        servidor_ok = False
        
        # Verificar se o servidor iniciou
        while tentativa < max_tentativas:
            time.sleep(1)
            tentativa += 1
            
            # Verificar se o processo ainda está rodando
            if process.poll() is not None:
                # Processo terminou, ler stderr se houver
                print(f"\n{RED}ERRO: O servidor terminou antes de iniciar!{RESET}")
                print(f"{YELLOW}Verificando logs de erro...{RESET}\n")
                # Tentar ler qualquer output restante
                try:
                    if process.stdout is not None:
                        output = process.stdout.read()
                        if output:
                            print(output)
                except:
                    pass
                print(f"\n{RED}Tente executar manualmente: npm run dev{RESET}")
                input("\nPressione ENTER para sair...")
                sys.exit(1)
            
            # Verificar se a porta está respondendo
            if verificar_porta_disponivel('localhost', 3000):
                servidor_ok = True
                break
            
            if tentativa % 3 == 0:
                print(f"    {YELLOW}Aguardando... ({tentativa}s){RESET}")
        
        if not servidor_ok:
            print(f"\n{RED}ERRO: Servidor não respondeu após {max_tentativas} segundos.{RESET}")
            print(f"{YELLOW}Verificando se há algum problema...{RESET}\n")
            # Tentar ler output para ver erros
            try:
                # Dar um pouco mais de tempo e verificar novamente
                time.sleep(2)
                if verificar_porta_disponivel('localhost', 3000):
                    servidor_ok = True
                else:
                    print(f"{RED}Servidor ainda não está respondendo.{RESET}")
                    print(f"{YELLOW}Verifique os logs acima para identificar o problema.{RESET}\n")
                    input("Pressione ENTER para sair...")
                    process.terminate()
                    sys.exit(1)
            except:
                pass
        
        # Verificação final: garantir que o backend ainda está rodando
        if backend_process:
            print(f"{YELLOW}[7/7]{RESET} Verificação final do backend...")
            backend_ainda_ok = False
            try:
                if verificar_porta_disponivel('localhost', 3001):
                    import urllib.request
                    req = urllib.request.Request('http://localhost:3001/api/health', method='GET')
                    req.add_header('User-Agent', 'Iniciar_App.py')
                    with urllib.request.urlopen(req, timeout=3) as response:
                        if response.status == 200:
                            backend_ainda_ok = True
                            print(f"    {GREEN}✓ Backend confirmado e funcionando!{RESET}\n")
            except:
                pass
            
            if not backend_ainda_ok:
                print(f"    {RED}⚠ AVISO: Backend não está respondendo corretamente!{RESET}")
                print(f"    {YELLOW}O frontend será aberto, mas pode não conseguir conectar ao backend.{RESET}")
                print(f"    {YELLOW}Verifique os logs do backend acima para identificar o problema.{RESET}\n")
        
        print(f"\n{GREEN}{'='*60}{RESET}")
        print(f"{GREEN}  ✓ Servidor iniciado com sucesso!{RESET}")
        print(f"{GREEN}  ✓ Abrindo navegador em: {url}{RESET}")
        print(f"{GREEN}{'='*60}{RESET}\n")
        
        # Abrir o navegador
        print(f"{YELLOW}[8/8]{RESET} Abrindo navegador...\n")
        webbrowser.open(url)
        
        print(f"{BLUE}Servidores rodando... Pressione Ctrl+C para encerrar.{RESET}\n")
        if backend_process:
            print(f"{BLUE}Backend: http://localhost:3001{RESET}")
        print(f"{BLUE}Frontend: {url}{RESET}\n")
        print(f"{YELLOW}Logs do servidor:{RESET}\n")
        print(f"{'='*60}\n")
        
        # Exibir logs do servidor em tempo real
        try:
            if process.stdout is not None:
                for line in iter(process.stdout.readline, ''):
                    if line:
                        print(line, end='')
            else:
                # Se stdout não estiver disponível, aguardar processo
                process.wait()
        except KeyboardInterrupt:
            print(f"\n\n{YELLOW}Encerrando servidores...{RESET}")
            process.terminate()
            process.wait()
            if backend_process:
                backend_process.terminate()
                backend_process.wait()
                print(f"{GREEN}✓ Backend encerrado.{RESET}")
            print(f"{GREEN}✓ Frontend encerrado.{RESET}\n")
            sys.exit(0)
            
    except FileNotFoundError:
        print(f"\n{RED}{'='*60}{RESET}")
        print(f"{RED}ERRO: npm não encontrado durante a execução!{RESET}")
        print(f"{RED}{'='*60}{RESET}\n")
        print(f"    Isso não deveria acontecer após a verificação inicial.")
        print(f"    Tente reiniciar o terminal/PowerShell e executar novamente.")
        input("\nPressione ENTER para sair...")
        sys.exit(1)
    except Exception as e:
        print(f"\n{RED}{'='*60}{RESET}")
        print(f"{RED}ERRO: {str(e)}{RESET}")
        print(f"{RED}{'='*60}{RESET}\n")
        input("Pressione ENTER para sair...")
        sys.exit(1)

if __name__ == "__main__":
    main()

