@echo off
set HF_HOME=D:\sentinel_cache\hf
set HF_HUB_DISABLE_SYMLINKS_WARNING=1
set HF_HUB_DISABLE_XET=1
set OPENCV_LOG_LEVEL=ERROR
set OPENBLAS_NUM_THREADS=1
set TMP=D:\sentinel_cache\tmp
set TEMP=D:\sentinel_cache\tmp

if exist "D:\sentinel_venv\Scripts\python.exe" (
    D:\sentinel_venv\Scripts\python.exe "%~dp0sentinel_service\api_server.py" %*
) else (
    python "%~dp0sentinel_service\api_server.py" %*
)
