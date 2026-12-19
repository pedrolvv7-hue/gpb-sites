@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Mascote Leao: instalacao ===
where py >nul 2>nul || (echo Python nao encontrado. Instale em https://www.python.org/downloads/ marcando "Add python.exe to PATH". & pause & exit /b 1)
if not exist .venv py -3 -m venv .venv
call .venv\Scripts\activate.bat
python -m pip install --upgrade pip
pip install -r requirements.txt || (pause & exit /b 1)
echo.
set /p FUNDO=Instalar tambem o removedor de fundo local (opcional, ~300 MB)? [s/N] 
if /i "%FUNDO%"=="s" pip install -r requirements-fundo.txt
echo.
echo Pronto! Use "Iniciar Mascote.bat" para abrir.
pause
