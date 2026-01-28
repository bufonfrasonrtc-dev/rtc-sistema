@echo off
echo ========================================
echo   VERIFICANDO BACKEND - RTC BUFON ^& FRASSON
echo ========================================
echo.

echo Verificando se o backend esta rodando na porta 3001...
echo.

curl -s http://localhost:3001/api/ping >nul 2>&1
if errorlevel 1 (
    echo [ERRO] Backend NAO esta rodando na porta 3001!
    echo.
    echo Solucoes:
    echo 1. Execute: iniciar_backend.bat
    echo 2. Ou manualmente: npm start
    echo 3. Ou execute: python ..\Iniciar_App.py
    echo.
) else (
    echo [OK] Backend esta rodando!
    echo.
    echo Testando endpoint /api/health...
    curl -s http://localhost:3001/api/health
    echo.
    echo.
)

echo Verificando processos Node.js na porta 3001...
netstat -ano | findstr :3001
if errorlevel 1 (
    echo Nenhum processo encontrado na porta 3001.
) else (
    echo Processo encontrado na porta 3001.
)

echo.
pause
