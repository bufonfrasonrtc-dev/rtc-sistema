#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script para Limpar Dados Fictícios do Banco de Dados
PROJETO BUFON & FRASSON - RTC
Remove todos os registros das tabelas products e suppliers
"""

import os
import sys
from pathlib import Path

# Tentar importar bibliotecas
try:
    from dotenv import load_dotenv
    DOTENV_AVAILABLE = True
except ImportError:
    DOTENV_AVAILABLE = False
    print("ERRO: python-dotenv não está instalado. Execute: pip install python-dotenv")
    sys.exit(1)

try:
    import psycopg2
    PSYCOPG2_AVAILABLE = True
except ImportError:
    PSYCOPG2_AVAILABLE = False
    print("ERRO: psycopg2 não está instalado. Execute: pip install psycopg2-binary")
    sys.exit(1)

# Cores para output
GREEN = '\033[92m'
YELLOW = '\033[93m'
BLUE = '\033[94m'
RED = '\033[91m'
RESET = '\033[0m'
BOLD = '\033[1m'

def carregar_configuracao():
    """Carrega configurações do arquivo .env do backend."""
    script_dir = Path(__file__).parent.absolute()
    env_path = script_dir / "backend" / ".env"
    
    if not env_path.exists():
        print(f"{RED}ERRO: Arquivo .env não encontrado em: {env_path}{RESET}")
        print(f"{YELLOW}Certifique-se de que o arquivo backend/.env existe e está configurado.{RESET}")
        return None
    
    load_dotenv(env_path)
    
    # Tentar DATABASE_URL primeiro
    database_url = os.getenv('DATABASE_URL')
    if database_url:
        return {'connection_string': database_url}
    
    # Se não tiver DATABASE_URL, usar variáveis individuais
    db_host = os.getenv('DB_HOST')
    db_port = os.getenv('DB_PORT', '5432')
    db_name = os.getenv('DB_NAME', 'postgres')
    db_user = os.getenv('DB_USER')
    db_password = os.getenv('DB_PASSWORD')
    
    if not all([db_host, db_user, db_password]):
        print(f"{RED}ERRO: Configurações do banco de dados incompletas no .env{RESET}")
        print(f"{YELLOW}Configure DB_HOST, DB_USER, DB_PASSWORD ou DATABASE_URL{RESET}")
        return None
    
    return {
        'host': db_host,
        'port': int(db_port),
        'database': db_name,
        'user': db_user,
        'password': db_password
    }

def conectar_banco(config):
    """Conecta ao banco de dados PostgreSQL."""
    try:
        if 'connection_string' in config:
            conn = psycopg2.connect(
                config['connection_string'],
                connect_timeout=10
            )
        else:
            conn = psycopg2.connect(
                host=config['host'],
                port=config['port'],
                database=config['database'],
                user=config['user'],
                password=config['password'],
                connect_timeout=10
            )
        return conn
    except Exception as e:
        print(f"{RED}ERRO ao conectar ao banco de dados: {str(e)}{RESET}")
        return None

def verificar_tabelas_existem(conn):
    """Verifica se as tabelas existem."""
    try:
        cur = conn.cursor()
        cur.execute("""
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name IN ('products', 'suppliers')
        """)
        tabelas = [row[0] for row in cur.fetchall()]
        cur.close()
        return tabelas
    except Exception as e:
        print(f"{RED}ERRO ao verificar tabelas: {str(e)}{RESET}")
        return []

def contar_registros(conn):
    """Conta quantos registros existem nas tabelas."""
    try:
        cur = conn.cursor()
        total_produtos = 0
        total_fornecedores = 0
        
        # Verificar se tabela products existe
        cur.execute("""
            SELECT COUNT(*) 
            FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_name = 'products'
        """)
        if cur.fetchone()[0] > 0:
            cur.execute('SELECT COUNT(*) FROM products')
            total_produtos = cur.fetchone()[0]
        
        # Verificar se tabela suppliers existe
        cur.execute("""
            SELECT COUNT(*) 
            FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_name = 'suppliers'
        """)
        if cur.fetchone()[0] > 0:
            cur.execute('SELECT COUNT(*) FROM suppliers')
            total_fornecedores = cur.fetchone()[0]
        
        cur.close()
        return total_produtos, total_fornecedores
    except Exception as e:
        print(f"{RED}ERRO ao contar registros: {str(e)}{RESET}")
        return None, None

def limpar_dados(conn):
    """Remove todos os registros das tabelas products e suppliers."""
    try:
        cur = conn.cursor()
        
        # Contar antes
        total_produtos_antes, total_fornecedores_antes = contar_registros(conn)
        
        print(f"\n{YELLOW}Registros antes da limpeza:{RESET}")
        print(f"  {BLUE}Produtos: {total_produtos_antes}{RESET}")
        print(f"  {BLUE}Fornecedores: {total_fornecedores_antes}{RESET}\n")
        
        # Se não houver registros, não precisa limpar
        if total_produtos_antes == 0 and total_fornecedores_antes == 0:
            print(f"{YELLOW}Nenhum registro encontrado. Nada para limpar.{RESET}")
            cur.close()
            return True
        
        # Verificar quais tabelas existem antes de limpar
        tabelas_existentes = verificar_tabelas_existem(conn)
        
        if not tabelas_existentes:
            print(f"{YELLOW}Nenhuma tabela encontrada (products ou suppliers).{RESET}")
            cur.close()
            return True
        
        produtos_deletados = 0
        fornecedores_deletados = 0
        
        # Limpar produtos se a tabela existir e tiver registros
        if 'products' in tabelas_existentes and total_produtos_antes > 0:
            print(f"\n{YELLOW}[1/2]{RESET} Limpando tabela products...")
            cur.execute('DELETE FROM products')
            produtos_deletados = cur.rowcount
        
        # Limpar fornecedores se a tabela existir e tiver registros
        if 'suppliers' in tabelas_existentes and total_fornecedores_antes > 0:
            print(f"{YELLOW}[2/2]{RESET} Limpando tabela suppliers...")
            cur.execute('DELETE FROM suppliers')
            fornecedores_deletados = cur.rowcount
        
        # Commit
        conn.commit()
        cur.close()
        
        print(f"\n{GREEN}[OK] Limpeza concluida com sucesso!{RESET}")
        print(f"  {GREEN}Produtos deletados: {produtos_deletados}{RESET}")
        print(f"  {GREEN}Fornecedores deletados: {fornecedores_deletados}{RESET}\n")
        
        # Verificar após limpeza
        total_produtos_depois, total_fornecedores_depois = contar_registros(conn)
        print(f"{BLUE}Registros após a limpeza:{RESET}")
        print(f"  {BLUE}Produtos: {total_produtos_depois}{RESET}")
        print(f"  {BLUE}Fornecedores: {total_fornecedores_depois}{RESET}\n")
        
        return True
        
    except Exception as e:
        print(f"{RED}ERRO ao limpar dados: {str(e)}{RESET}")
        conn.rollback()
        return False

def main():
    print(f"{BOLD}{BLUE}{'='*60}{RESET}")
    print(f"{BOLD}{BLUE}  LIMPEZA DE DADOS FICTÍCIOS - RTC{RESET}")
    print(f"{BOLD}{BLUE}{'='*60}{RESET}\n")
    
    # Carregar configuração
    print(f"{YELLOW}[1/3]{RESET} Carregando configurações...")
    config = carregar_configuracao()
    if not config:
        sys.exit(1)
        print(f"{GREEN}[OK] Configuracoes carregadas{RESET}\n")
    
    # Conectar ao banco
    print(f"{YELLOW}[2/3]{RESET} Conectando ao banco de dados...")
    conn = conectar_banco(config)
    if not conn:
        sys.exit(1)
    print(f"{GREEN}[OK] Conectado ao banco de dados{RESET}\n")
    
    try:
        # Limpar dados
        print(f"{YELLOW}[3/3]{RESET} Executando limpeza...")
        sucesso = limpar_dados(conn)
        
        if sucesso:
            print(f"{GREEN}{'='*60}{RESET}")
            print(f"{GREEN}  [OK] Processo concluido com sucesso!{RESET}")
            print(f"{GREEN}{'='*60}{RESET}\n")
        else:
            print(f"{RED}{'='*60}{RESET}")
            print(f"{RED}  [ERRO] Processo falhou{RESET}")
            print(f"{RED}{'='*60}{RESET}\n")
            sys.exit(1)
            
    finally:
        conn.close()
        print(f"{BLUE}Conexão com banco de dados fechada.{RESET}\n")

if __name__ == "__main__":
    main()
