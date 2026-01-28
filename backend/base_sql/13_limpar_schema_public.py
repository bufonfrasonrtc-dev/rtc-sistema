#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PROJETO BUFON & FRASSON - RTC
Script 14: Limpar Schema PUBLIC (Tabelas Antigas)
==================================================
Descrição: Remove todas as tabelas do schema public que foram
           importadas do dump do Aurora, preparando para usar
           apenas o schema PROJETOBEF

ATENÇÃO: Este script remove TODAS as tabelas do schema public!
"""

import os
import sys
from pathlib import Path

# Cores para output
GREEN = '\033[92m'
YELLOW = '\033[93m'
BLUE = '\033[94m'
RED = '\033[91m'
RESET = '\033[0m'
CHECK = '✓'
CROSS = '✗'

try:
    from dotenv import load_dotenv  # type: ignore
except ImportError:
    load_dotenv = None  # type: ignore
    print(f"{RED}{CROSS} python-dotenv não está instalado.{RESET}")
    print(f"  Instale com: pip install python-dotenv")
    sys.exit(1)

try:
    import psycopg2  # type: ignore
except ImportError:
    psycopg2 = None  # type: ignore
    print(f"{RED}{CROSS} psycopg2 não está instalado.{RESET}")
    print(f"  Instale com: pip install psycopg2-binary")
    sys.exit(1)


def obter_conexao():
    """Obtém conexão com o banco de dados."""
    script_dir = Path(__file__).parent.parent.parent.absolute()
    env_path = script_dir / "backend" / ".env"

    if not env_path.exists():
        raise RuntimeError(f"Arquivo .env não encontrado em: {env_path}")

    load_dotenv(env_path)

    database_url = os.getenv("DATABASE_URL")
    db_host = os.getenv("DB_HOST")
    db_user = os.getenv("DB_USER")
    db_password = os.getenv("DB_PASSWORD")
    db_name = os.getenv("DB_NAME", "postgres")
    db_port = int(os.getenv("DB_PORT", "5432"))

    # Verificar se é AWS RDS
    is_aws = db_host and 'rds.amazonaws.com' in db_host.lower()

    if database_url:
        if is_aws and 'sslmode' not in database_url.lower():
            if '?' in database_url:
                database_url += '&sslmode=require'
            else:
                database_url += '?sslmode=require'
        conn = psycopg2.connect(database_url, connect_timeout=10)
    elif all([db_host, db_user, db_password]):
        if is_aws:
            conn_string = f"host={db_host} port={db_port} dbname={db_name} user={db_user} password={db_password} sslmode=require connect_timeout=10"
            conn = psycopg2.connect(conn_string)
        else:
            conn = psycopg2.connect(
                host=db_host,
                port=db_port,
                database=db_name,
                user=db_user,
                password=db_password,
                connect_timeout=10
            )
    else:
        raise RuntimeError(
            "Configurações de banco incompletas no .env.\n"
            "Defina DATABASE_URL ou DB_HOST, DB_USER, DB_PASSWORD."
        )

    return conn


def listar_tabelas_public(conn):
    """Lista todas as tabelas do schema public."""
    with conn.cursor() as cur:
        cur.execute("""
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = 'public'
            AND table_type = 'BASE TABLE'
            AND table_name NOT IN ('spatial_ref_sys')  -- Excluir tabelas do sistema
            ORDER BY table_name
        """)
        return [row[0] for row in cur.fetchall()]


def limpar_schema_public():
    """Remove todas as tabelas do schema public."""
    print(f"\n{RED}{'='*70}{RESET}")
    print(f"{RED}  ⚠ ATENÇÃO: LIMPAR SCHEMA PUBLIC{RESET}")
    print(f"{RED}{'='*70}{RESET}\n")
    print(f"{YELLOW}Este script irá APAGAR TODAS as tabelas do schema 'public'!{RESET}")
    print(f"{YELLOW}Isso inclui tabelas importadas do dump do Aurora.{RESET}\n")
    
    try:
        conn = obter_conexao()
        print(f"{GREEN}{CHECK} Conectado ao banco de dados{RESET}\n")
    except Exception as e:
        print(f"{RED}{CROSS} Erro ao conectar:{RESET}")
        print(f"{RED}{str(e)}{RESET}\n")
        return False
    
    try:
        # Listar tabelas
        tabelas = listar_tabelas_public(conn)
        
        if not tabelas:
            print(f"{YELLOW}⚠ Nenhuma tabela encontrada no schema public{RESET}\n")
            conn.close()
            return True
        
        print(f"{BLUE}Encontradas {len(tabelas)} tabela(s) no schema public:{RESET}")
        for tabela in tabelas:
            print(f"  • {tabela}")
        print()
        
        # Confirmação
        print(f"{RED}⚠ ATENÇÃO: Todas essas tabelas serão REMOVIDAS!{RESET}\n")
        resposta = input(f"{YELLOW}Digite 'SIM' para confirmar: {RESET}")
        
        if resposta != 'SIM':
            print(f"{BLUE}Operação cancelada.{RESET}\n")
            conn.close()
            return False
        
        # Dropar tabelas
        print(f"\n{YELLOW}Removendo tabelas...{RESET}\n")
        with conn.cursor() as cur:
            for tabela in tabelas:
                print(f"{YELLOW}Removendo: {tabela}{RESET}")
                cur.execute(f'DROP TABLE IF EXISTS public."{tabela}" CASCADE')
                print(f"  {GREEN}{CHECK} Tabela {tabela} removida{RESET}")
            
            conn.commit()
        
        print(f"\n{GREEN}{CHECK} Schema public limpo com sucesso!{RESET}")
        print(f"{GREEN}As tabelas antigas foram removidas.{RESET}")
        print(f"{BLUE}Agora você pode usar apenas o schema PROJETOBEF.{RESET}\n")
        
        conn.close()
        return True
        
    except Exception as e:
        conn.rollback()
        print(f"\n{RED}{CROSS} Erro ao limpar schema:{RESET}")
        print(f"{RED}{str(e)}{RESET}\n")
        conn.close()
        return False


if __name__ == "__main__":
    try:
        limpar_schema_public()
    except KeyboardInterrupt:
        print(f"\n\n{YELLOW}Operação cancelada pelo usuário.{RESET}\n")
        sys.exit(1)
    except Exception as e:
        print(f"\n{RED}{CROSS} Erro fatal:{RESET}")
        print(f"{RED}{str(e)}{RESET}\n")
        import traceback
        traceback.print_exc()
        sys.exit(1)
