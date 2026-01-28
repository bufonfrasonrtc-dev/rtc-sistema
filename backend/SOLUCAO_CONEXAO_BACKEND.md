# Solução para Problemas de Conexão com o Backend

## Problema
Erro `ERR_CONNECTION_REFUSED` ao tentar conectar ao backend na porta 3001.

## Causas Possíveis

1. **Backend não está rodando** - O servidor backend não foi iniciado
2. **Porta 3001 ocupada** - Outro processo está usando a porta 3001
3. **Erro na inicialização** - O backend está travando ao tentar conectar ao banco de dados
4. **Dependências não instaladas** - As dependências do backend não foram instaladas

## Soluções

### Solução 1: Iniciar o Backend Manualmente (Recomendado)

#### Opção A: Usar o script batch
1. Execute o arquivo `iniciar_backend.bat` nesta pasta (backend)
2. Aguarde o servidor iniciar (você verá mensagens no console)
3. O servidor estará disponível em `http://localhost:3001`

#### Opção B: Usar o script Python principal
1. Execute na raiz do projeto: `python Iniciar_App.py`
2. O script iniciará automaticamente o backend e o frontend

#### Opção C: Iniciar manualmente via terminal
```bash
cd backend
npm install  # Se ainda não instalou as dependências
npm start
```

### Solução 2: Verificar se o Backend Está Rodando

Execute o arquivo `verificar_backend.bat` nesta pasta para verificar:
- Se há algum processo na porta 3001
- Se o endpoint `/api/health` está respondendo
- Se o endpoint `/api/ping` está respondendo

### Solução 3: Verificar Porta Ocupada

Se a porta 3001 estiver ocupada:

1. **Windows:**
   ```powershell
   netstat -ano | findstr :3001
   ```
   Isso mostrará o PID do processo. Para encerrar:
   ```powershell
   taskkill /PID <PID> /F
   ```

2. **Ou altere a porta no backend:**
   - Edite `.env` e altere `PORT=3001` para outra porta (ex: `PORT=3002`)
   - Edite `../frontend/src/config.ts` e altere a URL da API

### Solução 4: Verificar Problemas de Conexão com Banco de Dados

O backend pode estar travando ao tentar conectar ao banco de dados AWS. 

**O servidor agora inicia mesmo se o banco não conectar**, mas você verá avisos no console.

Para verificar a conexão com o banco:
1. Verifique o arquivo `.env` - as credenciais devem estar corretas
2. Verifique se o Security Group do RDS permite conexões do seu IP
3. Verifique se há problemas de rede/firewall

### Solução 5: Reinstalar Dependências

Se houver problemas com as dependências:

```bash
cd backend
rm -rf node_modules package-lock.json  # Linux/Mac
# ou
rmdir /s node_modules  # Windows
del package-lock.json  # Windows

npm install
```

## Verificação Rápida

Execute estes comandos para verificar o status:

```bash
# Verificar se Node.js está instalado
node --version

# Verificar se npm está instalado
npm --version

# Verificar se o backend está respondendo
curl http://localhost:3001/api/ping

# Verificar health completo
curl http://localhost:3001/api/health
```

## Mensagens de Erro Comuns

### `ERR_CONNECTION_REFUSED`
- **Causa:** Backend não está rodando
- **Solução:** Inicie o backend usando uma das soluções acima

### `Failed to fetch`
- **Causa:** Backend não está acessível ou não está rodando
- **Solução:** Verifique se o backend está rodando e se a porta está correta

### `Timeout ao verificar banco de dados`
- **Causa:** O banco de dados está demorando para responder
- **Solução:** O servidor continuará funcionando, mas funcionalidades que dependem do banco podem não funcionar. Verifique a conexão com o banco.

## Estrutura de Arquivos

```
projeto/
├── backend/
│   ├── .env                    # Configurações do banco de dados
│   ├── package.json            # Dependências do backend
│   ├── server.js               # Servidor Express
│   ├── iniciar_backend.bat     # Script para iniciar backend
│   ├── verificar_backend.bat   # Script para verificar backend
│   └── node_modules/           # Dependências instaladas
├── frontend/
│   └── src/
│       ├── config.ts           # Configuração da URL da API
│       └── components/
│           └── Login.tsx       # Componente de login
└── Iniciar_App.py              # Script principal (inicia tudo)
```

## Próximos Passos

1. Execute `iniciar_backend.bat` nesta pasta ou `python ..\Iniciar_App.py` na raiz
2. Aguarde o servidor iniciar (você verá mensagens no console)
3. Acesse o frontend em `http://localhost:3000`
4. O frontend tentará conectar ao backend automaticamente

Se o problema persistir, verifique os logs do backend no console para identificar o erro específico.
