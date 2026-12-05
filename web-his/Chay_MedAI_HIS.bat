@echo off
title MedAI HIS — Khoi dong Web + SQL Server + FastAPI AI
cd /d "%~dp0"

echo [1/2] Khoi dong dich vu FastAPI AI (Port 8000)...
start "MedAI FastAPI AI (Port 8000)" cmd /k "cd /d %~dp0..\ai-service && "C:\Users\Lenovo\AppData\Local\Python\bin\python.exe" -m uvicorn app:app --host 127.0.0.1 --port 8000"

timeout /t 2 /nobreak >nul

echo [2/2] Khoi dong MedAI HIS Web Server (Port 5170)...
start "" "http://localhost:5170"
dotnet run --urls http://localhost:5170
pause
