#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script de Verificação do Backend
PROJETO BUFON & FRASSON - RTC
Verifica se o backend está rodando e acessível na porta 3001.
"""

import socket
import subprocess
import sys
import requests
from pathlib import Path

def verificar_porta(host, port, timeout=2):
    """Verifica se uma porta está respondendo."""
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.settimeout(timeout)
        result = sock.connect_ex((host, port))
        sock.close()
        return result == 0
    except:
        return False

def verificar_backend_http():
    """Verifica se o backend responde via HTTP."""
    try:
        response = requests.get('http://localhost:3001/api/health', timeout=3)
        if response.status_code == 200:
            return True, response.json()
        return False, None
    except requests.exceptions.ConnectionError:
        return False, None
    except Exception as e:
        return False, str(e)

def verificar_processo_backend():
    """Verifica se há um processo Node.js rodando na porta 3001."""
    try:
        if sys.platform == "win32":
            # Windows: usar netstat
            result = subprocess.run(
                ["netstat", "-ano"],
                capture_output=True,
                text=True,
                shell=True
            )
            if ":3001" in result.stdout:
                # Encontrar PID
                for line in result.stdout.split('\n'):
                    if ":3001" in line and "LISTENING" in line:
                        parts = line.split()
                        if len(parts) > 0:
                            return True, parts[-1]
        else:
            # Linux/Mac: usar lsof
            result = subprocess.run(
                ["lsof", "-i", ":3001"],
                capture_output=True,
                text=True
            )
            if result.returncode == 0 and result.stdout:
                return True, result.stdout.split('\n')[1] if len(result.stdout.split('\n')) > 1 else "Processo encontrado"
    except:
        pass
    return False, None

def main():
    print("=" * 60)
    print("  VERIFICAÇÃO DO BACKEND - RTC BUFON & FRASSON")
    print("=" * 60)
    print()
    
    # Verificação 1: Porta está aberta?
    print("[1/4] Verificando se a porta 3001 está aberta...")
    porta_aberta = verificar_porta('localhost', 3001)
    if porta_aberta:
        print("    ✓ Porta 3001 está aberta e respondendo")
    else:
        print("    ✗ Porta 3001 não está respondendo")
        print("    → O backend provavelmente não está rodando")
    print()
    
    # Verificação 2: Processo na porta
    print("[2/4] Verificando se há processo na porta 3001...")
    processo_ok, info_processo = verificar_processo_backend()
    if processo_ok:
        print(f"    ✓ Processo encontrado na porta 3001")
        if info_processo:
            print(f"    → {info_processo}")
    else:
        print("    ✗ Nenhum processo encontrado na porta 3001")
    print()
    
    # Verificação 3: HTTP Health Check
    print("[3/4] Verificando resposta HTTP do backend...")
    try:
        http_ok, health_data = verificar_backend_http()
        if http_ok:
            print("    ✓ Backend respondeu via HTTP")
            if health_data:
                print(f"    → Status: {health_data.get('status', 'N/A')}")
                if 'database' in health_data:
                    db_info = health_data['database']
                    print(f"    → Banco configurado: {db_info.get('configured', False)}")
                    print(f"    → Banco conectado: {db_info.get('connected', False)}")
        else:
            print("    ✗ Backend não respondeu via HTTP")
            if health_data:
                print(f"    → Erro: {health_data}")
    except ImportError:
        print("    ⚠ Biblioteca 'requests' não instalada")
        print("    → Execute: pip install requests")
    print()
    
    # Verificação 4: Diretório backend
    print("[4/4] Verificando estrutura do backend...")
    script_dir = Path(__file__).parent.parent.parent.absolute()
    backend_dir = script_dir / "backend"
    
    if backend_dir.exists():
        print(f"    ✓ Diretório backend encontrado: {backend_dir}")
        
        package_json = backend_dir / "package.json"
        if package_json.exists():
            print("    ✓ package.json encontrado")
        else:
            print("    ✗ package.json não encontrado")
        
        node_modules = backend_dir / "node_modules"
        if node_modules.exists():
            print("    ✓ node_modules encontrado")
        else:
            print("    ✗ node_modules não encontrado")
            print("    → Execute: cd backend && npm install")
        
        env_file = backend_dir / ".env"
        if env_file.exists():
            print("    ✓ Arquivo .env encontrado")
        else:
            print("    ⚠ Arquivo .env não encontrado")
            print("    → Configure o arquivo backend/.env com as credenciais do banco")
    else:
        print(f"    ✗ Diretório backend não encontrado: {backend_dir}")
    print()
    
    # Resumo e recomendações
    print("=" * 60)
    print("  RESUMO E RECOMENDAÇÕES")
    print("=" * 60)
    print()
    
    if porta_aberta and processo_ok:
        print("✓ Backend parece estar rodando corretamente!")
        print()
        print("Se ainda assim você vê erro de conexão:")
        print("  1. Verifique se não há firewall bloqueando a porta 3001")
        print("  2. Tente acessar manualmente: http://localhost:3001/api/health")
        print("  3. Verifique os logs do backend para erros")
    elif not porta_aberta:
        print("✗ Backend NÃO está rodando na porta 3001")
        print()
        print("SOLUÇÕES:")
        print("  1. Execute o script de inicialização:")
        print("     python python/tools/iniciar_app.py")
        print()
        print("  2. OU inicie o backend manualmente:")
        print("     cd backend")
        print("     npm start")
        print()
        print("  3. Verifique se a porta 3001 não está ocupada por outro processo")
        print("     (Windows) netstat -ano | findstr :3001")
        print("     (Linux/Mac) lsof -i :3001")
    else:
        print("⚠ Backend pode estar iniciando ou há algum problema")
        print()
        print("Aguarde alguns segundos e execute este script novamente")
    
    print()
    input("Pressione ENTER para sair...")

if __name__ == "__main__":
    main()
