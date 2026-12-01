@echo off
cd /d "%~dp0"
if not exist "node_modules\vite\bin\vite.js" (
  call npm.cmd ci || goto fail
)
call npm.cmd run build || goto fail
if not exist ".venv\Scripts\python.exe" (
  py -m venv .venv 2>nul || python -m venv .venv || goto fail
)
".venv\Scripts\python.exe" -c "import fastapi,uvicorn; from backend.api import app" 2>nul && goto run
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r backend\requirements.txt || goto fail
:run
".venv\Scripts\python.exe" chay.py || goto fail
exit /b
:fail
echo Khoi dong that bai. Xem thong bao phia tren.
pause
