#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Funções comuns de banco de dados.
Utilitários compartilhados entre os motores Python.
"""

import os
import sys
from pathlib import Path

try:
    from dotenv import load_dotenv
except ImportError:
    load_dotenv = None

try:
    import psycopg2
    from psycopg2.extras import RealDictCursor
except ImportError:
    psycopg2 = None
    RealDictCursor = None


def carregar_configuracao():
    """
    Carrega configurações do arquivo .env.
    
    Returns:
        dict: Dicionário com as configurações do banco de dados
    """
    # Tentar carregar do backend/.env primeiro
    script_dir = Path(__file__).parent.parent.parent
    env_paths = [
        script_dir / "backend" / ".env",
        script_dir / ".env",
        script_dir / "python" / ".env"
    ]
    
    for env_path in env_paths:
        if env_path.exists() and load_dotenv:
            load_dotenv(env_path)
            break
    
    # Obter configurações
    config = {
        'host': os.getenv('DB_HOST') or os.getenv('DATABASE_HOST'),
        'port': int(os.getenv('DB_PORT', 5432)),
        'database': os.getenv('DB_NAME') or os.getenv('DATABASE_NAME', 'postgres'),
        'user': os.getenv('DB_USER') or os.getenv('DATABASE_USER'),
        'password': os.getenv('DB_PASSWORD') or os.getenv('DATABASE_PASSWORD'),
    }
    
    # Se tiver DATABASE_URL, usar ela
    database_url = os.getenv('DATABASE_URL')
    if database_url:
        return {'database_url': database_url}
    
    return config


def conectar_banco(config=None):
    """
    Conecta ao banco de dados PostgreSQL.
    
    Args:
        config (dict, optional): Configurações do banco. Se None, carrega do .env
    
    Returns:
        psycopg2.connection: Conexão com o banco de dados
    
    Raises:
        ImportError: Se psycopg2 não estiver instalado
        psycopg2.Error: Se houver erro na conexão
    """
    if psycopg2 is None:
        raise ImportError(
            "psycopg2 não está instalado!\n"
            "Para instalar, execute: pip install psycopg2-binary"
        )
    
    if config is None:
        config = carregar_configuracao()
    
    # Se tiver database_url, usar ela
    if 'database_url' in config:
        return psycopg2.connect(
            config['database_url'],
            connect_timeout=10
        )
    
    # Validar configurações
    required = ['host', 'user', 'password', 'database']
    missing = [key for key in required if not config.get(key)]
    if missing:
        raise ValueError(
            f"Configurações faltando: {', '.join(missing)}\n"
            f"Configure o arquivo backend/.env com as credenciais do banco."
        )
    
    # Conectar
    try:
        conn = psycopg2.connect(
            host=config['host'],
            port=config.get('port', 5432),
            database=config['database'],
            user=config['user'],
            password=config['password'],
            connect_timeout=10,
            sslmode='require'
        )
        return conn
    except psycopg2.OperationalError as e:
        raise ConnectionError(
            f"Erro ao conectar ao banco de dados:\n{str(e)}\n"
            f"Verifique as credenciais no arquivo backend/.env"
        )


def executar_query(conn, query, params=None, fetch=True):
    """
    Executa uma query SQL e retorna os resultados.
    
    Args:
        conn: Conexão com o banco
        query (str): Query SQL
        params (tuple, optional): Parâmetros para a query
        fetch (bool): Se True, retorna os resultados
    
    Returns:
        list: Lista de resultados (se fetch=True)
    """
    with conn.cursor(cursor_factory=RealDictCursor) as cursor:
        cursor.execute(query, params)
        if fetch:
            return cursor.fetchall()
        conn.commit()
        return None
