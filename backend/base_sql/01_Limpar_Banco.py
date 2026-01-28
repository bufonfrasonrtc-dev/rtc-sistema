#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script para limpar o banco de dados PostgreSQL do projeto,
mantendo apenas o usuário master:

  Email: marcoslima@compliance-ce.com.br
"""

import os
from pathlib import Path

try:
    from dotenv import load_dotenv  # type: ignore
except ImportError:
    load_dotenv = None  # type: ignore

try:
    import psycopg2  # type: ignore
except ImportError:
    psycopg2 = None  # type: ignore


def obter_conexao():
    script_dir = Path(__file__).parent.absolute()
    env_path = script_dir / "backend" / ".env"

    if not env_path.exists():
        raise RuntimeError(f"Arquivo .env não encontrado em: {env_path}")

    if load_dotenv is None:
        raise RuntimeError(
            "python-dotenv não está instalado. Instale com:\n"
            "    pip install python-dotenv"
        )

    if psycopg2 is None:
        raise RuntimeError(
            "psycopg2-binary não está instalado. Instale com:\n"
            "    pip install psycopg2-binary"
        )

    load_dotenv(env_path)

    database_url = os.getenv("DATABASE_URL")
    db_host = os.getenv("DB_HOST")
    db_user = os.getenv("DB_USER")
    db_password = os.getenv("DB_PASSWORD")
    db_name = os.getenv("DB_NAME", "postgres")
    db_port = int(os.getenv("DB_PORT", "5432"))

    if database_url:
        conn = psycopg2.connect(database_url)
    elif all([db_host, db_user, db_password]):
        conn = psycopg2.connect(
            host=db_host,
            port=db_port,
            database=db_name,
            user=db_user,
            password=db_password,
        )
    else:
        raise RuntimeError(
            "Configurações de banco incompletas no .env.\n"
            "Defina DATABASE_URL ou DB_HOST, DB_USER, DB_PASSWORD."
        )

    return conn


def limpar_banco():
    sql = """
    BEGIN;

    TRUNCATE TABLE
        public.validation_runs,
        public.user_companies,
        public.company_descricao_reduzida_preferences,
        public.products,
        public.suppliers,
        public.companies,
        public.ncm_tributacao_rtc,
        public.api_configurations
    RESTART IDENTITY CASCADE;

    DELETE FROM public.users
    WHERE email <> 'marcoslima@compliance-ce.com.br';

    COMMIT;
    """

    conn = obter_conexao()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(sql)
        print("✅ Banco limpo com sucesso, mantendo apenas o usuário master.")
    finally:
        conn.close()


if __name__ == "__main__":
    try:
        limpar_banco()
    except Exception as e:
        print("❌ Erro ao limpar o banco:")
        print(e)
