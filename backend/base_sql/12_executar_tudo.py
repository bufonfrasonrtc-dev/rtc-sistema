#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PROJETO BUFON & FRASSON - RTC
Script 12: Executar Todos os Scripts SQL
==========================================
Descrição: Executa todos os scripts SQL sequencialmente para criar
           o schema PROJETOBEF e todas as tabelas do zero.

Ordem de execução:
  01 - Criar schema PROJETOBEF
  02 - Criar tabela users
  03 - Criar tabela companies
  04 - Criar tabela products
  05 - Criar tabela suppliers
  06 - Criar tabela user_companies
  07 - Criar tabela ncm_tributacao_rtc
  08 - Criar tabela api_configurations
  09 - Criar tabela company_descricao_reduzida_preferences
  10 - Criar tabela validation_runs
  11 - Criar índices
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
    from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT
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


def executar_script_sql(conn, arquivo_sql):
    """Executa um arquivo SQL."""
    script_dir = Path(__file__).parent.absolute()
    caminho_sql = script_dir / arquivo_sql

    if not caminho_sql.exists():
        raise FileNotFoundError(f"Arquivo SQL não encontrado: {caminho_sql}")

    print(f"  {BLUE}Executando: {arquivo_sql}{RESET}")
    
    with open(caminho_sql, 'r', encoding='utf-8') as f:
        conteudo_sql = f.read()

    try:
        with conn.cursor() as cur:
            # Executar o SQL
            cur.execute(conteudo_sql)
            conn.commit()
        print(f"  {GREEN}{CHECK} {arquivo_sql} executado com sucesso!{RESET}")
        return True
    except Exception as e:
        conn.rollback()
        print(f"  {RED}{CROSS} Erro ao executar {arquivo_sql}:{RESET}")
        print(f"  {RED}{str(e)}{RESET}")
        return False


def main():
    """Função principal."""
    print(f"\n{BLUE}{'='*70}{RESET}")
    print(f"{BLUE}  PROJETO BUFON & FRASSON - RTC{RESET}")
    print(f"{BLUE}  Criando Schema PROJETOBEF e Tabelas{RESET}")
    print(f"{BLUE}{'='*70}{RESET}\n")

    # Lista de scripts SQL em ordem
    scripts_sql = [
        "01_criar_schema.sql",
        "02_criar_tabela_users.sql",
        "03_criar_tabela_companies.sql",
        "04_criar_tabela_products.sql",
        "05_criar_tabela_suppliers.sql",
        "06_criar_tabela_user_companies.sql",
        "07_criar_tabela_ncm_tributacao_rtc.sql",
        "08_criar_tabela_api_configurations.sql",
        "09_criar_tabela_company_descricao_reduzida_preferences.sql",
        "10_criar_tabela_validation_runs.sql",
        "11_criar_indices.sql"
    ]

    # Conectar ao banco
    print(f"{YELLOW}[1/2]{RESET} Conectando ao banco de dados...")
    try:
        conn = obter_conexao()
        print(f"  {GREEN}{CHECK} Conectado com sucesso!{RESET}\n")
    except Exception as e:
        print(f"  {RED}{CROSS} Erro ao conectar:{RESET}")
        print(f"  {RED}{str(e)}{RESET}\n")
        sys.exit(1)

    # Executar scripts
    print(f"{YELLOW}[2/2]{RESET} Executando scripts SQL...\n")
    
    sucessos = 0
    falhas = 0
    
    for i, script in enumerate(scripts_sql, 1):
        print(f"{BLUE}[{i}/{len(scripts_sql)}]{RESET} {script}")
        if executar_script_sql(conn, script):
            sucessos += 1
        else:
            falhas += 1
        print()  # Linha em branco

    # Fechar conexão
    conn.close()

    # Resumo
    print(f"{BLUE}{'='*70}{RESET}")
    if falhas == 0:
        print(f"{GREEN}  {CHECK} TODOS OS SCRIPTS EXECUTADOS COM SUCESSO!{RESET}")
        print(f"{GREEN}  Schema PROJETOBEF criado e todas as tabelas estão prontas.{RESET}")
    else:
        print(f"{YELLOW}  ⚠ Execução concluída com {falhas} erro(s).{RESET}")
        print(f"{YELLOW}  {sucessos} script(s) executado(s) com sucesso.{RESET}")
        print(f"{YELLOW}  {falhas} script(s) falharam.{RESET}")
    print(f"{BLUE}{'='*70}{RESET}\n")

    # Verificar tabelas criadas
    if falhas == 0:
        print(f"{YELLOW}Verificando tabelas criadas...{RESET}")
        try:
            conn = obter_conexao()
            with conn.cursor() as cur:
                cur.execute("""
                    SELECT table_name
                    FROM information_schema.tables
                    WHERE table_schema = 'PROJETOBEF'
                    ORDER BY table_name
                """)
                tabelas = cur.fetchall()
                if tabelas:
                    print(f"  {GREEN}{CHECK} Tabelas encontradas no schema PROJETOBEF:{RESET}")
                    for (tabela,) in tabelas:
                        print(f"    • {tabela}")
                else:
                    print(f"  {YELLOW}⚠ Nenhuma tabela encontrada no schema PROJETOBEF{RESET}")
            conn.close()
        except Exception as e:
            print(f"  {RED}{CROSS} Erro ao verificar tabelas: {str(e)}{RESET}")
        print()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print(f"\n\n{YELLOW}Operação cancelada pelo usuário.{RESET}\n")
        sys.exit(1)
    except Exception as e:
        print(f"\n{RED}{CROSS} Erro fatal:{RESET}")
        print(f"{RED}{str(e)}{RESET}\n")
        import traceback
        traceback.print_exc()
        sys.exit(1)
