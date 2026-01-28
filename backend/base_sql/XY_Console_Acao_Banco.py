#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PROJETO BUFON & FRASSON - RTC
Script XY: Console de Ação do Banco de Dados (Interface Gráfica)
================================================================
Sala de Comando Centralizada para Gerenciamento do Banco de Dados

Funcionalidades:
  - Criar schema PROJETOBEF e todas as tabelas
  - Limpar schema PROJETOBEF
  - Verificar status do banco
  - Executar scripts individuais
  - Interface gráfica moderna com barra de progresso
"""

import os
import sys
import time
import threading
from pathlib import Path
from typing import List, Tuple, Optional
from datetime import datetime

try:
    from dotenv import load_dotenv  # type: ignore
except ImportError:
    load_dotenv = None  # type: ignore

try:
    import psycopg2  # type: ignore
except ImportError:
    psycopg2 = None  # type: ignore

try:
    import tkinter as tk
    from tkinter import ttk, scrolledtext, messagebox
    TKINTER_AVAILABLE = True
except ImportError:
    TKINTER_AVAILABLE = False


class BancoConsole:
    """Console principal para gerenciamento do banco."""
    
    def __init__(self):
        self.script_dir = Path(__file__).parent.absolute()
        self.env_path = self.script_dir.parent / ".env"
        self.scripts_sql = [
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
        self.root = None
        self.log_text = None
        self.progress_bar = None
        self.status_label = None
        self.progress_label = None
    
    def obter_conexao(self):
        """Obtém conexão com o banco de dados."""
        if not self.env_path.exists():
            raise RuntimeError(f"Arquivo .env não encontrado em: {self.env_path}")
        
        if load_dotenv is None:
            raise RuntimeError("python-dotenv não está instalado. Instale com: pip install python-dotenv")
        
        if psycopg2 is None:
            raise RuntimeError("psycopg2 não está instalado. Instale com: pip install psycopg2-binary")
        
        load_dotenv(self.env_path)
        
        database_url = os.getenv("DATABASE_URL")
        db_host = os.getenv("DB_HOST")
        db_user = os.getenv("DB_USER")
        db_password = os.getenv("DB_PASSWORD")
        db_name = os.getenv("DB_NAME", "postgres")
        db_port = int(os.getenv("DB_PORT", "5432"))
        
        # Verificar se é AWS RDS pelo hostname
        is_aws = db_host and 'rds.amazonaws.com' in db_host.lower()
        
        if database_url:
            # Se DATABASE_URL já tem sslmode, usar diretamente
            # Se não tiver e for AWS, adicionar
            if is_aws and 'sslmode' not in database_url.lower():
                if '?' in database_url:
                    database_url += '&sslmode=require'
                else:
                    database_url += '?sslmode=require'
            conn = psycopg2.connect(database_url, connect_timeout=10)
        elif all([db_host, db_user, db_password]):
            # Construir connection string
            # Para AWS RDS, SSL é obrigatório
            if is_aws:
                conn_string = f"host={db_host} port={db_port} dbname={db_name} user={db_user} password={db_password} sslmode=require connect_timeout=10"
            else:
                conn_string = f"host={db_host} port={db_port} dbname={db_name} user={db_user} password={db_password} connect_timeout=10"
            conn = psycopg2.connect(conn_string)
        else:
            raise RuntimeError(
                "Configurações de banco incompletas no .env.\n"
                "Defina DATABASE_URL ou DB_HOST, DB_USER, DB_PASSWORD."
            )
        
        return conn
    
    def log(self, mensagem: str, tipo: str = "info"):
        """Adiciona mensagem ao log."""
        if self.log_text:
            timestamp = datetime.now().strftime("%H:%M:%S")
            if tipo == "success":
                prefix = "✓"
                color = "green"
            elif tipo == "error":
                prefix = "✗"
                color = "red"
            elif tipo == "warning":
                prefix = "⚠"
                color = "orange"
            elif tipo == "info":
                prefix = "ℹ"
                color = "blue"
            else:
                prefix = "•"
                color = "black"
            
            self.log_text.insert(tk.END, f"[{timestamp}] {prefix} {mensagem}\n")
            self.log_text.see(tk.END)
            self.root.update()
    
    def atualizar_progresso(self, valor: int, total: int, texto: str = ""):
        """Atualiza a barra de progresso."""
        if self.progress_bar:
            percent = (valor / total) * 100 if total > 0 else 0
            self.progress_bar['value'] = percent
            if self.progress_label:
                self.progress_label.config(text=f"{texto} ({valor}/{total}) - {percent:.1f}%")
            self.root.update()
    
    def executar_script_sql(self, conn, arquivo_sql: str) -> Tuple[bool, Optional[str]]:
        """Executa um arquivo SQL."""
        caminho_sql = self.script_dir / arquivo_sql
        
        if not caminho_sql.exists():
            return False, f"Arquivo SQL não encontrado: {caminho_sql}"
        
        try:
            with open(caminho_sql, 'r', encoding='utf-8') as f:
                conteudo_sql = f.read()
            
            with conn.cursor() as cur:
                cur.execute(conteudo_sql)
                conn.commit()
            
            return True, None
        except Exception as e:
            conn.rollback()
            return False, str(e)
    
    def criar_todas_tabelas_thread(self):
        """Thread para criar todas as tabelas."""
        try:
            self.log("Conectando ao banco de dados...", "info")
            conn = self.obter_conexao()
            self.log("Conectado com sucesso!", "success")
            
            sucessos = 0
            falhas = 0
            erros = []
            
            total = len(self.scripts_sql)
            
            for i, script in enumerate(self.scripts_sql, 1):
                self.log(f"Executando: {script}", "info")
                self.atualizar_progresso(i - 1, total, f"Processando {script}")
                
                sucesso, erro = self.executar_script_sql(conn, script)
                
                if sucesso:
                    self.log(f"{script} executado com sucesso!", "success")
                    sucessos += 1
                else:
                    self.log(f"Erro em {script}: {erro}", "error")
                    falhas += 1
                    erros.append((script, erro))
                
                time.sleep(0.1)
            
            self.atualizar_progresso(total, total, "Concluído!")
            
            conn.close()
            
            # Resumo
            if falhas == 0:
                self.log("TODOS OS SCRIPTS EXECUTADOS COM SUCESSO!", "success")
                self.log("Schema PROJETOBEF criado e todas as tabelas estão prontas.", "success")
                messagebox.showinfo("Sucesso", "Todas as tabelas foram criadas com sucesso!")
            else:
                self.log(f"Execução concluída com {falhas} erro(s).", "warning")
                self.log(f"{sucessos} script(s) executado(s) com sucesso.", "info")
                self.log(f"{falhas} script(s) falharam.", "error")
                if erros:
                    erro_msg = "\n".join([f"{s}: {e[:100]}" for s, e in erros])
                    messagebox.showerror("Erros", f"Alguns scripts falharam:\n\n{erro_msg}")
            
        except Exception as e:
            self.log(f"Erro fatal: {str(e)}", "error")
            messagebox.showerror("Erro", f"Erro ao executar: {str(e)}")
        finally:
            # Reabilitar botões
            for widget in self.root.winfo_children():
                if isinstance(widget, tk.Frame):
                    for child in widget.winfo_children():
                        if isinstance(child, tk.Button):
                            child.config(state=tk.NORMAL)
    
    def criar_todas_tabelas(self):
        """Cria schema e todas as tabelas."""
        resposta = messagebox.askyesno(
            "Confirmar",
            "Deseja criar o schema PROJETOBEF e todas as tabelas?\n\n"
            "Esta operação executará 11 scripts SQL sequencialmente."
        )
        
        if not resposta:
            return
        
        # Desabilitar botões durante execução
        for widget in self.root.winfo_children():
            if isinstance(widget, tk.Frame):
                for child in widget.winfo_children():
                    if isinstance(child, tk.Button):
                        child.config(state=tk.DISABLED)
        
        self.log("=" * 70, "info")
        self.log("CRIANDO SCHEMA PROJETOBEF E TODAS AS TABELAS", "info")
        self.log("=" * 70, "info")
        
        # Executar em thread separada
        thread = threading.Thread(target=self.criar_todas_tabelas_thread, daemon=True)
        thread.start()
    
    def limpar_schema_projetobef_thread(self):
        """Thread para limpar schema."""
        try:
            self.log("Conectando ao banco de dados...", "info")
            conn = self.obter_conexao()
            self.log("Conectado com sucesso!", "success")
            
            with conn.cursor() as cur:
                cur.execute("""
                    SELECT table_name
                    FROM information_schema.tables
                    WHERE table_schema = 'PROJETOBEF'
                    AND table_type = 'BASE TABLE'
                    ORDER BY table_name
                """)
                tabelas = [row[0] for row in cur.fetchall()]
                
                if not tabelas:
                    self.log("Nenhuma tabela encontrada no schema PROJETOBEF", "warning")
                    conn.close()
                    messagebox.showinfo("Info", "Nenhuma tabela encontrada para remover.")
                    return
                
                self.log(f"Encontradas {len(tabelas)} tabela(s) para remover", "info")
                total = len(tabelas)
                
                for i, tabela in enumerate(tabelas, 1):
                    self.log(f"Removendo tabela: {tabela}", "info")
                    self.atualizar_progresso(i - 1, total, f"Removendo {tabela}")
                    cur.execute(f'DROP TABLE IF EXISTS PROJETOBEF."{tabela}" CASCADE')
                    time.sleep(0.05)
                
                self.atualizar_progresso(total, total, "Concluído!")
                conn.commit()
            
            self.log("Schema PROJETOBEF limpo com sucesso!", "success")
            conn.close()
            messagebox.showinfo("Sucesso", "Schema PROJETOBEF limpo com sucesso!")
            
        except Exception as e:
            self.log(f"Erro ao limpar schema: {str(e)}", "error")
            messagebox.showerror("Erro", f"Erro ao limpar schema: {str(e)}")
        finally:
            # Reabilitar botões
            for widget in self.root.winfo_children():
                if isinstance(widget, tk.Frame):
                    for child in widget.winfo_children():
                        if isinstance(child, tk.Button):
                            child.config(state=tk.NORMAL)
    
    def limpar_schema_projetobef(self):
        """Remove todas as tabelas do schema PROJETOBEF."""
        resposta = messagebox.askyesno(
            "⚠ ATENÇÃO",
            "Esta operação irá APAGAR TODOS OS DADOS do schema PROJETOBEF!\n\n"
            "Tem certeza que deseja continuar?",
            icon='warning'
        )
        
        if not resposta:
            return
        
        # Confirmação dupla
        resposta2 = messagebox.askyesno(
            "Confirmação Final",
            "Digite 'SIM' para confirmar (clique em 'Sim'):\n\n"
            "Esta ação NÃO pode ser desfeita!",
            icon='warning'
        )
        
        if not resposta2:
            return
        
        # Desabilitar botões
        for widget in self.root.winfo_children():
            if isinstance(widget, tk.Frame):
                for child in widget.winfo_children():
                    if isinstance(child, tk.Button):
                        child.config(state=tk.DISABLED)
        
        self.log("=" * 70, "info")
        self.log("LIMPAR SCHEMA PROJETOBEF", "warning")
        self.log("=" * 70, "info")
        
        # Executar em thread
        thread = threading.Thread(target=self.limpar_schema_projetobef_thread, daemon=True)
        thread.start()
    
    def verificar_status_thread(self):
        """Thread para verificar status."""
        try:
            self.log("Conectando ao banco de dados...", "info")
            conn = self.obter_conexao()
            self.log("Conectado com sucesso!", "success")
            
            # Detectar se é AWS
            load_dotenv(self.env_path)
            db_host = os.getenv("DB_HOST", "")
            is_aws = 'rds.amazonaws.com' in db_host.lower() if db_host else False
            
            with conn.cursor() as cur:
                # Informações do banco
                cur.execute("""
                    SELECT 
                        current_database() as database,
                        current_user as user,
                        version() as version,
                        inet_server_addr() as server_address,
                        inet_server_port() as server_port
                """)
                db_info = cur.fetchone()
                
                self.log("=" * 70, "info")
                self.log("INFORMAÇÕES DO BANCO DE DADOS", "info")
                self.log("=" * 70, "info")
                
                # Status de conexão AWS
                server_ip = db_info[3] or 'N/A'
                
                if is_aws:
                    # Extrair região do hostname
                    regiao = "N/A"
                    partes = db_host.split('.')
                    for parte in partes:
                        if parte.startswith('us-') or parte.startswith('sa-') or \
                           parte.startswith('eu-') or parte.startswith('ap-'):
                            regiao = parte
                            break
                    
                    self.log("🌐 CONEXÃO: AWS RDS (Nuvem)", "success")
                    self.log(f"   ✓ Host: {db_host}", "info")
                    self.log(f"   ✓ Região: {regiao}", "info")
                    self.log(f"   ✓ Tipo: Amazon RDS PostgreSQL", "info")
                    if server_ip and server_ip.startswith('172.31.'):
                        self.log(f"   ✓ IP Privado AWS VPC: {server_ip}", "info")
                else:
                    self.log("💻 CONEXÃO: Local/Outro", "info")
                    if db_host:
                        self.log(f"   Host: {db_host}", "info")
                
                self.log("", "info")
                self.log("Detalhes da Conexão:", "info")
                self.log(f"  Database: {db_info[0]}", "info")
                self.log(f"  User: {db_info[1]}", "info")
                self.log(f"  Server IP: {server_ip}", "info")
                self.log(f"  Server Port: {db_info[4] or 'N/A'}", "info")
                self.log(f"  PostgreSQL: {db_info[2].split(',')[0]}", "info")
                self.log("", "info")
                
                # Verificar schema PROJETOBEF
                cur.execute("""
                    SELECT EXISTS (
                        SELECT FROM information_schema.schemata 
                        WHERE schema_name = 'PROJETOBEF'
                    )
                """)
                schema_exists = cur.fetchone()[0]
                
                if schema_exists:
                    self.log("Schema PROJETOBEF existe", "success")
                    
                    # Listar tabelas
                    cur.execute("""
                        SELECT table_name
                        FROM information_schema.tables
                        WHERE table_schema = 'PROJETOBEF'
                        AND table_type = 'BASE TABLE'
                        ORDER BY table_name
                    """)
                    tabelas = cur.fetchall()
                    
                    if tabelas:
                        self.log(f"Tabelas no schema PROJETOBEF ({len(tabelas)}):", "info")
                        for (tabela,) in tabelas:
                            try:
                                cur.execute(f'SELECT COUNT(*) FROM PROJETOBEF."{tabela}"')
                                count = cur.fetchone()[0]
                                status = "✓" if count > 0 else "⚠"
                                self.log(f"  {status} {tabela} ({count} registros)", "info")
                            except:
                                self.log(f"  ⚠ {tabela} (erro ao contar)", "warning")
                    else:
                        self.log("Nenhuma tabela encontrada no schema PROJETOBEF", "warning")
                else:
                    self.log("Schema PROJETOBEF não existe", "error")
                    self.log("Execute a opção 1 para criar o schema e tabelas.", "info")
                
                # Verificar índices
                cur.execute("""
                    SELECT COUNT(*)
                    FROM pg_indexes
                    WHERE schemaname = 'PROJETOBEF'
                """)
                indices_count = cur.fetchone()[0]
                self.log(f"Índices no schema PROJETOBEF: {indices_count}", "info")
                
                # Verificar tabelas no schema public (tabelas antigas)
                cur.execute("""
                    SELECT COUNT(*)
                    FROM information_schema.tables
                    WHERE table_schema = 'public'
                    AND table_type = 'BASE TABLE'
                    AND table_name NOT IN ('spatial_ref_sys')
                """)
                tabelas_public = cur.fetchone()[0]
                
                if tabelas_public > 0:
                    self.log("", "info")
                    self.log("=" * 70, "warning")
                    self.log(f"⚠ ATENÇÃO: {tabelas_public} tabela(s) encontrada(s) no schema PUBLIC", "warning")
                    self.log("Essas são tabelas antigas do dump do Aurora.", "warning")
                    self.log("Use a opção 5 para limpar o schema public.", "warning")
                    self.log("=" * 70, "warning")
                else:
                    self.log("", "info")
                    self.log("✓ Schema public está limpo (sem tabelas antigas)", "success")
            
            conn.close()
            self.log("Verificação concluída!", "success")
            
        except Exception as e:
            self.log(f"Erro ao verificar status: {str(e)}", "error")
            messagebox.showerror("Erro", f"Erro ao verificar status: {str(e)}")
    
    def verificar_status(self):
        """Verifica status do banco e tabelas."""
        self.log("=" * 70, "info")
        self.log("VERIFICANDO STATUS DO BANCO DE DADOS", "info")
        self.log("=" * 70, "info")
        
        thread = threading.Thread(target=self.verificar_status_thread, daemon=True)
        thread.start()
    
    def executar_script_individual(self):
        """Abre diálogo para executar script individual."""
        dialog = tk.Toplevel(self.root)
        dialog.title("Executar Script Individual")
        dialog.geometry("500x400")
        dialog.transient(self.root)
        dialog.grab_set()
        
        # Centralizar
        dialog.update_idletasks()
        x = (dialog.winfo_screenwidth() // 2) - (500 // 2)
        y = (dialog.winfo_screenheight() // 2) - (400 // 2)
        dialog.geometry(f"500x400+{x}+{y}")
        
        tk.Label(dialog, text="Escolha o script para executar:", font=("Arial", 10, "bold")).pack(pady=10)
        
        listbox = tk.Listbox(dialog, height=15, font=("Courier", 9))
        listbox.pack(fill=tk.BOTH, expand=True, padx=10, pady=10)
        
        for script in self.scripts_sql:
            listbox.insert(tk.END, script)
        
        def executar():
            selecionado = listbox.curselection()
            if not selecionado:
                messagebox.showwarning("Aviso", "Selecione um script!")
                return
            
            script = self.scripts_sql[selecionado[0]]
            dialog.destroy()
            
            self.log(f"Executando script individual: {script}", "info")
            
            def executar_thread():
                try:
                    conn = self.obter_conexao()
                    self.log(f"Conectado ao banco de dados", "success")
                    sucesso, erro = self.executar_script_sql(conn, script)
                    
                    if sucesso:
                        self.log(f"{script} executado com sucesso!", "success")
                        messagebox.showinfo("Sucesso", f"Script {script} executado com sucesso!")
                    else:
                        self.log(f"Erro ao executar {script}: {erro}", "error")
                        messagebox.showerror("Erro", f"Erro ao executar script:\n\n{erro}")
                    
                    conn.close()
                except Exception as e:
                    self.log(f"Erro: {str(e)}", "error")
                    messagebox.showerror("Erro", f"Erro: {str(e)}")
            
            thread = threading.Thread(target=executar_thread, daemon=True)
            thread.start()
        
        frame_buttons = tk.Frame(dialog)
        frame_buttons.pack(pady=10)
        
        tk.Button(frame_buttons, text="Executar", command=executar, bg="#4CAF50", fg="white", 
                 font=("Arial", 9, "bold"), padx=20, pady=5).pack(side=tk.LEFT, padx=5)
        tk.Button(frame_buttons, text="Cancelar", command=dialog.destroy, bg="#f44336", fg="white",
                 font=("Arial", 9, "bold"), padx=20, pady=5).pack(side=tk.LEFT, padx=5)
    
    def limpar_schema_public_thread(self):
        """Thread para limpar schema public (tabelas antigas do Aurora)."""
        try:
            self.log("Conectando ao banco de dados...", "info")
            conn = self.obter_conexao()
            self.log("Conectado com sucesso!", "success")
            
            with conn.cursor() as cur:
                # Listar todas as tabelas do schema public
                cur.execute("""
                    SELECT table_name
                    FROM information_schema.tables
                    WHERE table_schema = 'public'
                    AND table_type = 'BASE TABLE'
                    AND table_name NOT IN ('spatial_ref_sys')
                    ORDER BY table_name
                """)
                tabelas = [row[0] for row in cur.fetchall()]
                
                if not tabelas:
                    self.log("Nenhuma tabela encontrada no schema public", "warning")
                    conn.close()
                    messagebox.showinfo("Info", "Nenhuma tabela encontrada no schema public para remover.")
                    return
                
                self.log(f"Encontradas {len(tabelas)} tabela(s) no schema public:", "info")
                for tabela in tabelas:
                    self.log(f"  • {tabela}", "info")
                self.log("", "info")
                
                total = len(tabelas)
                
                # Dropar tabelas
                for i, tabela in enumerate(tabelas, 1):
                    self.log(f"Removendo tabela: {tabela}", "info")
                    self.atualizar_progresso(i - 1, total, f"Removendo {tabela}")
                    cur.execute(f'DROP TABLE IF EXISTS public."{tabela}" CASCADE')
                    time.sleep(0.05)
                
                self.atualizar_progresso(total, total, "Concluído!")
                conn.commit()
            
            self.log("Schema public limpo com sucesso!", "success")
            self.log("As tabelas antigas do dump do Aurora foram removidas.", "success")
            self.log("Agora você pode usar apenas o schema PROJETOBEF.", "info")
            conn.close()
            messagebox.showinfo("Sucesso", "Schema public limpo com sucesso!\n\nAs tabelas antigas foram removidas.")
            
        except Exception as e:
            self.log(f"Erro ao limpar schema public: {str(e)}", "error")
            messagebox.showerror("Erro", f"Erro ao limpar schema public: {str(e)}")
        finally:
            # Reabilitar botões
            for widget in self.root.winfo_children():
                if isinstance(widget, tk.Frame):
                    for child in widget.winfo_children():
                        if isinstance(child, tk.Button):
                            child.config(state=tk.NORMAL)
    
    def limpar_schema_public(self):
        """Remove todas as tabelas do schema public (tabelas antigas do Aurora)."""
        resposta = messagebox.askyesno(
            "⚠ ATENÇÃO",
            "Esta operação irá APAGAR TODAS as tabelas do schema 'public'!\n\n"
            "Isso inclui tabelas importadas do dump do Aurora.\n\n"
            "Tem certeza que deseja continuar?",
            icon='warning'
        )
        
        if not resposta:
            return
        
        # Confirmação dupla
        resposta2 = messagebox.askyesno(
            "Confirmação Final",
            "Digite 'SIM' para confirmar (clique em 'Sim'):\n\n"
            "Todas as tabelas do schema public serão removidas!\n"
            "Esta ação NÃO pode ser desfeita!",
            icon='warning'
        )
        
        if not resposta2:
            return
        
        # Desabilitar botões
        for widget in self.root.winfo_children():
            if isinstance(widget, tk.Frame):
                for child in widget.winfo_children():
                    if isinstance(child, tk.Button):
                        child.config(state=tk.DISABLED)
        
        self.log("=" * 70, "info")
        self.log("LIMPAR SCHEMA PUBLIC (Tabelas Antigas do Aurora)", "warning")
        self.log("=" * 70, "info")
        
        # Executar em thread
        thread = threading.Thread(target=self.limpar_schema_public_thread, daemon=True)
        thread.start()
    
    def limpar_log(self):
        """Limpa o log."""
        if self.log_text:
            self.log_text.delete(1.0, tk.END)
            self.log("Log limpo", "info")
    
    def criar_interface(self):
        """Cria a interface gráfica."""
        self.root = tk.Tk()
        self.root.title("PROJETO BUFON & FRASSON - RTC | Console de Ação do Banco de Dados")
        self.root.geometry("900x700")
        self.root.configure(bg="#f5f5f5")
        
        # Centralizar janela
        self.root.update_idletasks()
        x = (self.root.winfo_screenwidth() // 2) - (900 // 2)
        y = (self.root.winfo_screenheight() // 2) - (700 // 2)
        self.root.geometry(f"900x700+{x}+{y}")
        
        # Cabeçalho
        header = tk.Frame(self.root, bg="#2c5282", height=80)
        header.pack(fill=tk.X)
        header.pack_propagate(False)
        
        tk.Label(header, text="PROJETO BUFON & FRASSON - RTC", 
                font=("Arial", 16, "bold"), bg="#2c5282", fg="white").pack(pady=5)
        tk.Label(header, text="Console de Ação do Banco de Dados", 
                font=("Arial", 11), bg="#2c5282", fg="#e0e0e0").pack()
        
        # Frame principal
        main_frame = tk.Frame(self.root, bg="#f5f5f5")
        main_frame.pack(fill=tk.BOTH, expand=True, padx=10, pady=10)
        
        # Frame de botões
        buttons_frame = tk.Frame(main_frame, bg="#f5f5f5")
        buttons_frame.pack(fill=tk.X, pady=(0, 10))
        
        # Botões
        btn_criar = tk.Button(buttons_frame, text="1. Criar Schema e Tabelas", 
                             command=self.criar_todas_tabelas,
                             bg="#4CAF50", fg="white", font=("Arial", 10, "bold"),
                             padx=15, pady=10, cursor="hand2")
        btn_criar.pack(side=tk.LEFT, padx=5)
        
        btn_limpar = tk.Button(buttons_frame, text="2. Limpar Schema", 
                              command=self.limpar_schema_projetobef,
                              bg="#ff9800", fg="white", font=("Arial", 10, "bold"),
                              padx=15, pady=10, cursor="hand2")
        btn_limpar.pack(side=tk.LEFT, padx=5)
        
        btn_status = tk.Button(buttons_frame, text="3. Verificar Status", 
                              command=self.verificar_status,
                              bg="#2196F3", fg="white", font=("Arial", 10, "bold"),
                              padx=15, pady=10, cursor="hand2")
        btn_status.pack(side=tk.LEFT, padx=5)
        
        btn_individual = tk.Button(buttons_frame, text="4. Script Individual", 
                                  command=self.executar_script_individual,
                                  bg="#9C27B0", fg="white", font=("Arial", 10, "bold"),
                                  padx=15, pady=10, cursor="hand2")
        btn_individual.pack(side=tk.LEFT, padx=5)
        
        btn_limpar_public = tk.Button(buttons_frame, text="5. Limpar Schema Public", 
                                      command=self.limpar_schema_public,
                                      bg="#e91e63", fg="white", font=("Arial", 10, "bold"),
                                      padx=15, pady=10, cursor="hand2")
        btn_limpar_public.pack(side=tk.LEFT, padx=5)
        
        btn_limpar_log = tk.Button(buttons_frame, text="Limpar Log", 
                                  command=self.limpar_log,
                                  bg="#757575", fg="white", font=("Arial", 9),
                                  padx=10, pady=10, cursor="hand2")
        btn_limpar_log.pack(side=tk.RIGHT, padx=5)
        
        # Barra de progresso
        progress_frame = tk.Frame(main_frame, bg="#f5f5f5")
        progress_frame.pack(fill=tk.X, pady=(0, 10))
        
        self.progress_label = tk.Label(progress_frame, text="Pronto", 
                                       font=("Arial", 9), bg="#f5f5f5", anchor="w")
        self.progress_label.pack(fill=tk.X)
        
        self.progress_bar = ttk.Progressbar(progress_frame, mode='determinate', length=880)
        self.progress_bar.pack(fill=tk.X, pady=(5, 0))
        
        # Status
        self.status_label = tk.Label(main_frame, text="Status: Aguardando ação...", 
                                     font=("Arial", 9, "italic"), bg="#f5f5f5", 
                                     fg="#666", anchor="w")
        self.status_label.pack(fill=tk.X, pady=(0, 5))
        
        # Área de log
        log_frame = tk.Frame(main_frame, bg="#f5f5f5")
        log_frame.pack(fill=tk.BOTH, expand=True)
        
        tk.Label(log_frame, text="Log de Operações:", 
                font=("Arial", 10, "bold"), bg="#f5f5f5", anchor="w").pack(fill=tk.X, pady=(0, 5))
        
        self.log_text = scrolledtext.ScrolledText(log_frame, 
                                                  font=("Courier", 9),
                                                  bg="#1e1e1e", fg="#d4d4d4",
                                                  wrap=tk.WORD,
                                                  insertbackground="white")
        self.log_text.pack(fill=tk.BOTH, expand=True)
        
        # Log inicial
        self.log("Console iniciado. Pronto para operações.", "success")
        self.log("=" * 70, "info")
        
        # Rodapé
        footer = tk.Frame(self.root, bg="#2c5282", height=30)
        footer.pack(fill=tk.X, side=tk.BOTTOM)
        footer.pack_propagate(False)
        
        tk.Label(footer, text="© 2024 PROJETO BUFON & FRASSON - RTC", 
                font=("Arial", 8), bg="#2c5282", fg="#e0e0e0").pack(pady=5)
    
    def executar(self):
        """Inicia a interface gráfica."""
        if not TKINTER_AVAILABLE:
            print("ERRO: tkinter não está disponível!")
            print("No Linux, instale com: sudo apt-get install python3-tk")
            sys.exit(1)
        
        self.criar_interface()
        self.root.mainloop()


def main():
    """Função principal."""
    # Verificar dependências
    if load_dotenv is None:
        messagebox.showerror("Erro", "python-dotenv não está instalado.\n\nInstale com: pip install python-dotenv")
        sys.exit(1)
    
    if psycopg2 is None:
        messagebox.showerror("Erro", "psycopg2 não está instalado.\n\nInstale com: pip install psycopg2-binary")
        sys.exit(1)
    
    # Iniciar console
    console = BancoConsole()
    console.executar()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n\nEncerrando...\n")
        sys.exit(0)
    except Exception as e:
        print(f"\nErro fatal: {str(e)}\n")
        import traceback
        traceback.print_exc()
        sys.exit(1)
