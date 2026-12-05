@echo off
title MedAI HIS — Production Release Deploy (Port 5170 + FastAPI Port 8000)
cd /d "%~dp0"

echo [1/2] Khoi dong FastAPI AI Service (Production)...
start "MedAI FastAPI AI (8000)" cmd /k "cd /d %~dp0..\ai-service && "C:\Users\Lenovo\AppData\Local\Python\bin\python.exe" -m uvicorn app:app --host 127.0.0.1 --port 8000"

timeout /t 2 /nobreak >nul

echo [2/2] Khoi dong Web HIS Release Build (Production)...
cd /d "%~dp0web-his-release"
set ASPNETCORE_ENVIRONMENT=Production
set ASPNETCORE_URLS=http://localhost:5170
start "" "http://localhost:5170"
dotnet web-his.dll
pause
