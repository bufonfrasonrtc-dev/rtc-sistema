#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Sistema de logging compartilhado.
"""

import logging
import sys
from pathlib import Path


def configurar_logger(nome='rtc', nivel=logging.INFO):
    """
    Configura um logger padrão.
    
    Args:
        nome (str): Nome do logger
        nivel: Nível de log (logging.INFO, logging.DEBUG, etc.)
    
    Returns:
        logging.Logger: Logger configurado
    """
    logger = logging.getLogger(nome)
    logger.setLevel(nivel)
    
    # Evitar duplicar handlers
    if logger.handlers:
        return logger
    
    # Handler para console
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setLevel(nivel)
    
    # Formato
    formato = logging.Formatter(
        '%(asctime)s - %(name)s - %(levelname)s - %(message)s',
        datefmt='%Y-%m-%d %H:%M:%S'
    )
    console_handler.setFormatter(formato)
    
    logger.addHandler(console_handler)
    
    return logger
