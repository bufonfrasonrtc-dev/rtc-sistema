#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PROJETO BUFON & FRASSON - RTC
Script 00: Limpar Schema PROJETOBEF
====================================
Descrição: Remove todas as tabelas do schema PROJETOBEF
           (Use com cuidado! Isso apaga todos os dados)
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

    if database_url:
        conn = psycopg2.connect(database_url, connect_timeout=10)
    elif all([db_host, db_user, db_password]):
        conn = psycopg2.connect(
            host=db_host,
            port=db_port,
            database=db_name,
            user=db_user,
            password=db_password,
            connect_timeout=10,
            sslmode='require'
        )
    else:
        raise RuntimeError(
            "Configurações de banco incompletas no .env.\n"
            "Defina DATABASE_URL ou DB_HOST, DB_USER, DB_PASSWORD."
        )

    return conn


def limpar_schema_projetobef():
    """Remove todas as tabelas do schema PROJETOBEF."""
    print(f"\n{RED}{'='*70}{RESET}")
    print(f"{RED}  ⚠ ATENÇÃO: Esta operação irá APAGAR TODOS OS DADOS{RESET}")
    print(f"{RED}  do schema PROJETOBEF!{RESET}")
    print(f"{RED}{'='*70}{RESET}\n")
    
    resposta = input(f"{YELLOW}Deseja continuar? (digite 'SIM' para confirmar): {RESET}")
    
    if resposta != 'SIM':
        print(f"{BLUE}Operação cancelada.{RESET}\n")
        return

    conn = obter_conexao()
    try:
        with conn.cursor() as cur:
            # Desabilitar foreign keys temporariamente (não funciona no PostgreSQL)
            # Vamos dropar as tabelas na ordem correta
            
            # Listar todas as tabelas do schema
            cur.execute("""
                SELECT table_name
                FROM information_schema.tables
                WHERE table_schema = 'PROJETOBEF'
                AND table_type = 'BASE TABLE'
                ORDER BY table_name
            """)
            tabelas = [row[0] for row in cur.fetchall()]
            
            if not tabelas:
                print(f"{YELLOW}⚠ Nenhuma tabela encontrada no schema PROJETOBEF{RESET}\n")
                return
            
            print(f"{BLUE}Encontradas {len(tabelas)} tabela(s) para remover:{RESET}")
            for tabela in tabelas:
                print(f"  • {tabela}")
            print()
            
            # Dropar tabelas (CASCADE remove dependências)
            for tabela in tabelas:
                print(f"{YELLOW}Removendo tabela: {tabela}{RESET}")
                cur.execute(f'DROP TABLE IF EXISTS PROJETOBEF."{tabela}" CASCADE')
                print(f"  {GREEN}{CHECK} Tabela {tabela} removida{RESET}")
            
            conn.commit()
            
        print(f"\n{GREEN}{CHECK} Schema PROJETOBEF limpo com sucesso!{RESET}\n")
        
    except Exception as e:
        conn.rollback()
        print(f"\n{RED}{CROSS} Erro ao limpar schema:{RESET}")
        print(f"{RED}{str(e)}{RESET}\n")
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    try:
        limpar_schema_projetobef()
    except KeyboardInterrupt:
        print(f"\n\n{YELLOW}Operação cancelada pelo usuário.{RESET}\n")
        sys.exit(1)
    except Exception as e:
        print(f"\n{RED}{CROSS} Erro fatal:{RESET}")
        print(f"{RED}{str(e)}{RESET}\n")
        import traceback
        traceback.print_exc()
        sys.exit(1)
