#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Configurações compartilhadas.
Centraliza o carregamento de variáveis de ambiente.
"""

import os
from pathlib import Path

try:
    from dotenv import load_dotenv
except ImportError:
    load_dotenv = None


def carregar_env():
    """
    Carrega variáveis de ambiente do arquivo .env.
    """
    if load_dotenv is None:
        return
    
    # Tentar carregar do backend/.env primeiro
    script_dir = Path(__file__).parent.parent.parent
    env_paths = [
        script_dir / "backend" / ".env",
        script_dir / ".env",
        script_dir / "python" / ".env"
    ]
    
    for env_path in env_paths:
        if env_path.exists():
            load_dotenv(env_path)
            break


def get_config(key, default=None):
    """
    Obtém uma configuração do ambiente.
    
    Args:
        key (str): Nome da variável
        default: Valor padrão se não encontrar
    
    Returns:
        str: Valor da configuração
    """
    carregar_env()
    return os.getenv(key, default)
