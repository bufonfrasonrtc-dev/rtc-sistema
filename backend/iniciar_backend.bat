@echo off
echo ========================================
echo   INICIANDO BACKEND - RTC BUFON ^& FRASSON
echo ========================================
echo.

cd /d "%~dp0"

echo Verificando se Node.js esta instalado...
node --version >nul 2>&1
if errorlevel 1 (
    echo ERRO: Node.js nao encontrado!
    echo Instale o Node.js de https://nodejs.org/
    pause
    exit /b 1
)

echo Node.js encontrado!
echo.

echo Verificando dependencias...
if not exist "node_modules" (
    echo Instalando dependencias...
    call npm install
    if errorlevel 1 (
        echo ERRO: Falha ao instalar dependencias!
        pause
        exit /b 1
    )
)

echo.
echo Iniciando servidor backend na porta 3001...
echo.
echo Pressione Ctrl+C para parar o servidor
echo.

call npm start

pause
