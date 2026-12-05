@echo off
title MedAI HIS — FastAPI AI Service (Port 8000)
cd /d "%~dp0"
set PY="C:\Users\Lenovo\AppData\Local\Python\bin\python.exe"
if not exist "models\icd10_model.joblib" (
  echo Dang huan luyen mo hinh AI ICD-10 lan dau...
  %PY% train_model.py
)
echo Dang khoi dong FastAPI AI Service tai http://127.0.0.1:8000 (Swagger: /docs)...
%PY% -m uvicorn app:app --host 127.0.0.1 --port 8000
pause
